import { cloneCareerState } from '../engine/cloneCareerState';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowUp, ExternalLink, GripVertical, Lock, MessageSquare, Plane, ShieldAlert, Sparkles, TrendingUp, Unlock, UserMinus, Users, X } from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import { getDraftCandidateDisplayRange } from '../data/draftPool';
import { UniformNumberBoard } from './UniformNumberBoard';
import { computeCareerBattingRates, getLiveCareerStats, getNationalityDisplay, getTwoWayLiveCareerStats } from '../data/playerMetadata';
import {
  applyAllCoachFormRecommendations,
  applyCoachFormRecommendation,
  applyManagerPreGameRecommendation,
  formatKrwBillionKorean,
  formatKrwContractSummary,
  getCoachDevelopmentalRecommendations,
  getCoachFormLineupRecommendations,
  getManagerPreGameRecommendation,
  getOverseasTrainingQuotaStatus,
  isPlayerOnNationalTeamDuty,
  MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON,
  MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER,
  MAX_OVERSEAS_TRAINING_PER_PLAYER_SEASON,
  OVERSEAS_TRAINING_PROGRAMS,
  recruitDevelopmentalCandidate,
  releaseDomesticPlayerToWaiver,
  sendPlayerToOverseasTraining,
} from '../engine/franchiseSystems';
import {
  buildBattingProfile,
  buildPitchRepertoire,
  changePlayerUniformNumber,
  decideMedicalReturn,
  getIntensiveRehabCutDays,
  hasUsedIntensiveRehabToday,
  setTeamCaptain,
} from '../engine/deepFranchise';
import {
  approveRehabFirstTeamActivation,
  hydrateInjuryRehabStateInPlace,
  isPlayerBlockedFromFirstTeamByRehab,
  REHAB_STAGES,
  togglePlayerRehabDelegation,
} from '../engine/injuryRehabEngine';
import {
  applyOptimizedBattingLineup,
  evaluatePlayerSlotSuitability,
  getBattingOrderTier,
  optimizeBattingLineup,
} from '../engine/lineupOptimizer';
import {
  fixMyTeamLineupPositions,
  getEffectiveHitterPrimaryPosition,
  REQUIRED_STARTING_POSITIONS,
  validateStartingLineup,
} from '../engine/lineupValidationEngine';
import {
  getRecommendedReleaseCandidates,
  getRecommendedRosterMoves,
} from '../engine/recommendations';
import {
  calcAVG,
  calcERA,
  calcOBP,
  calcOPS,
  calcSLG,
  calcWHIP,
  emptyBatterStats,
  emptyPitcherStats,
  formatIP,
  formatRate2,
  formatRate3,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
  isTwoWayAutoDual,
} from '../engine/stats';
import {
  checkDevelopmentalConversionEligibility,
  getClubRosterQuotaSummary,
} from '../engine/developmentalEngine';
import { evaluateFranchiseStar } from '../engine/franchiseStarEngine';
import {
  getTradeBlockIneligibilityReason,
  MAX_TRADE_BLOCK_PLAYERS,
  togglePlayerOnTradeBlock,
  togglePlayerTradeBlocked,
} from '../engine/incomingTradeEngine';
import {
  computeYoYSalaryChange,
  executeMarkedOffseasonReleases,
  getPlayerContractExpiryAlert,
  getPlayerRetirementAlert,
  togglePlayerOffseasonReleaseMark,
} from '../engine/leagueLifeEngine';
import { CountryFlag, NationalityBadge } from './CountryFlag';
import {
  applyRecommendedTrainingBatch,
  autoRebalanceUserClubRoster,
  callUpPlayer,
  computeRecommendedTrainingFocus,
  convertDevelopmentalPlayer,
  demotePlayer,
  getKboFirstTeamRosterLimits,
  releaseDevelopmentalPlayer,
  releaseForeignPlayer,
  reorderBullpen,
  reorderLineupOrder,
  reorderStartingRotation,
  setLineupSlot,
  setNextStartingPitcher,
  setUserRotationLock,
  swapLineupOrder,
  swapRotationWithBullpen,
  switchTwoWayPlayerRole,
  togglePitcherRotationSpot,
  toggleTwoWayAutoDualMode,
  updateRosterPlacement,
} from '../engine/transactions';
import {
  canHoldPlayerMeeting,
  conductGmPlayerMeeting,
  getDissatisfactionLevel,
  getPlayerDissatisfaction,
  getReSignResistanceAssessment,
  GM_MEETING_ACTIONS,
} from '../engine/dissatisfactionEngine';
import {
  ALL_BULLPEN_ROLES,
  BullpenRoleType,
  getPitcherRestDays,
  normalizeBullpenRole,
  setTeamBullpenPitcherRole,
} from '../engine/pitchingUsageEngine';
import { getCurrentCareerDate } from '../engine/salaryCapEngine';
import {
  formatFoggedRatingRange,
  getFoggedRatingBounds,
  getScoutedRatingDisplay,
} from '../engine/scoutingFogEngine';
import {
  formatMilitaryStatusLabel,
  formatThrowsBatsKorean,
  isMilitaryServing,
  resolveDisplayMilitaryStatus,
} from '../engine/militaryEngine';
import {
  ALL_FIELD_POSITIONS,
  ALL_HITTER_LINEUP_POSITIONS,
  computeEffectiveFieldingAtPosition,
  formatCompactPlayerPosition,
  getPositionProficiency,
} from '../engine/positionEngine';
import {
  getLearnablePitchesForPitcher,
  getSeasonLabUsage,
  MAX_PLAYER_LAB_SESSIONS_PER_SEASON,
  PLAYER_LAB_PROGRAMS,
  runPlayerLabProgram,
} from '../engine/playerLabEngine';
import {
  clearLineupPins,
  getActiveLineupPins,
  getLineupPinMode,
  setLineupPin,
  type LineupPinMode,
} from '../engine/lineupPinEngine';
import {
  ASSIGNABLE_PITCHER_ROLES,
  canChangePitcherRole,
  changePitcherRole,
  getPitcherAssignedRole,
  isCatcherCapable,
  setPersonalCatcher,
  type AssignablePitcherRole,
} from '../engine/pitcherRoleEngine';
import {
  followsTrainingRecommendation,
  getTrainingFocusDescription,
  getTrainingFocusOptions,
  isPlayerAtPotentialCap,
} from '../engine/trainingFocus';
import {
  BatterStats,
  CareerSave,
  GmMeetingAction,
  LineupRestPolicy,
  OverseasTrainingRecord,
  PitcherStats,
  PitchTypeName,
  Player,
  PlayerLabProgramId,
  Position,
  RosterTier,
  TrainingFocus,
} from '../types/kbo';
import { LineupDiamondView } from './LineupDiamondView';
import { OotpRatingsPanel } from './OotpRatingsPanel';
import { PlayerCategoryTag } from './PlayerCategoryTag';
import { PlayerPortrait } from './PlayerPortrait';
import { RosterSeasonStatsCell, getSeasonPerformanceScore } from './RosterSeasonStatsCell';
import {
  BatterSprayChart,
  extractPlayerRadarAxes,
  PitcherMovementChart,
  ScoutingRadarChart,
} from './PlayerVisualCharts';
import {
  FranchiseStarIcon,
  isFranchiseStarPlayer,
  PlayerCompactTag,
  PlayerFaCountdownBadge,
  PlayerForeignFlag,
  PlayerHandednessBadge,
} from './PlayerStatusCompact';
import { RosterPresetPanel } from './RosterPresetPanel';
import { TeamLogo } from './TeamLogo';

interface RosterLineupViewProps {
  career: CareerSave;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onSelectPlayer?: (playerId: string) => void;
  /** 전체 상세의 '선수 관리' 버튼 → 관리 카드 열기 요청 */
  manageRequest?: { id: string; n: number } | null;
  /** 관리 카드 열기 요청 처리 완료 (요청을 비워 화면 재진입 시 다시 열리지 않게) */
  onManageRequestHandled?: () => void;
}

const LINEUP_REST_POLICIES: { value: LineupRestPolicy; desc: string }[] = [
  { value: '주전 우선', desc: '주전을 최대한 매일 기용합니다.' },
  { value: '균형', desc: '나이·포지션에 맞춰 가끔 하루씩 쉬게 합니다.' },
  { value: '휴식 우선', desc: '고참과 포수를 자주 쉬게 하고 후보 출전을 늘립니다.' },
];

/** 타율/출루율/장타율 */
function formatSlashLine(b: BatterStats): string {
  return [calcAVG(b.H, b.AB), calcOBP(b.H, b.BB, b.HBP, b.AB, b.SF), calcSLG(b.TB, b.AB)].map(formatRate3).join('/');
}

/** 선수 역할에 맞는 훈련 목록. 이전 세이브에서 역할과 다른 훈련이 배정돼 있으면 그 항목도 함께 보여준다. */
function getTrainingOptionsFor(p: Player): TrainingFocus[] {
  const opts = getTrainingFocusOptions(p);
  return opts.includes(p.trainingFocus) ? opts : [...opts, p.trainingFocus];
}

export const RosterLineupView: React.FC<RosterLineupViewProps> = ({
  career,
  fogOfWarScouting = false,
  onUpdateCareer,
  onSelectPlayer,
  manageRequest = null,
  onManageRequestHandled,
}) => {
  const [subTab, setSubTab] = useState<'lineup' | 'roster' | 'growth' | 'injuries' | 'numbers'>('lineup');
  const [showDiamondView, setShowDiamondView] = useState<boolean>(true);
  const [tierFilter, setTierFilter] = useState<'ALL' | RosterTier>('1군');
  const [roleFilter, setRoleFilter] = useState<'ALL' | '타자' | '투수'>('ALL');
  const [positionFilter, setPositionFilter] = useState<'ALL' | Position>('ALL');
  const [sortKey, setSortKey] = useState<
    'uniformNumber' | 'name' | 'salary' | 'position' | 'age' | 'ability' | 'potential' | 'form' | 'perf' | 'rosterTier'
  >('ability');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [growthScope, setGrowthScope] = useState<'team' | 'league'>('team');
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedPlayerRaw, setSelectedPlayer] = useState<Player | null>(null);
  const selectedPlayer = selectedPlayerRaw
    ? (career.players[selectedPlayerRaw.id] ?? selectedPlayerRaw)
    : null;
  const [uniformDraft, setUniformDraft] = useState<string>('');
  const [showOptimizerPreview, setShowOptimizerPreview] = useState<boolean>(false);
  const [dragItem, setDragItem] = useState<{
    kind: 'lineup' | 'rotation' | 'bullpen';
    fromIdx: number;
  } | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<{
    kind: 'lineup' | 'rotation' | 'bullpen';
    index: number;
  } | null>(null);
  const [labPlayerId, setLabPlayerId] = useState<string>('');
  const [labProgramId, setLabProgramId] = useState<PlayerLabProgramId>('NEW_PITCH');
  const [labPitchType, setLabPitchType] = useState<PitchTypeName>('스위퍼');
  const [confirmReleaseDevId, setConfirmReleaseDevId] = useState<string | null>(null);

  useEffect(() => {
    setUniformDraft('');
  }, [selectedPlayer?.id]);

  useEffect(() => {
    if (!selectedPlayer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPlayer(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPlayer]);

  // 마지막으로 연 선수 행 강조 (표시 전용)
  const [pickedId, setPickedId] = useState<string | null>(null);

  const openPlayerCard = (playerId: string) => {
    const target = career.players[playerId];
    if (!target) return;
    setPickedId(playerId);
    // 선수 이름 클릭은 어디서나 전체 상세로 통일 — 관리 카드는 전체 상세의 '선수 관리' 버튼으로 연다
    if (onSelectPlayer) {
      onSelectPlayer(playerId);
    } else {
      setSelectedPlayer(target);
    }
  };

  // 전체 상세에서 '선수 관리' 요청 시 관리 카드 열기
  useEffect(() => {
    if (!manageRequest) return;
    const target = career.players[manageRequest.id];
    if (target) setSelectedPlayer(target);
    onManageRequestHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manageRequest?.n]);

  const handleReorderList = (
    kind: 'lineup' | 'rotation' | 'bullpen',
    fromIdx: number,
    toIdx: number
  ) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    try {
      setNotice(null);
      if (kind === 'lineup') {
        onUpdateCareer(reorderLineupOrder(career, fromIdx, toIdx));
      } else if (kind === 'rotation') {
        onUpdateCareer(reorderStartingRotation(career, fromIdx, toIdx));
      } else {
        onUpdateCareer(reorderBullpen(career, fromIdx, toIdx));
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '순번 변경 실패');
    }
  };

  const lineupPins = getActiveLineupPins(career, career.playerTeamId);
  const handleSetLineupPin = (playerId: string, mode: LineupPinMode) => {
    try {
      onUpdateCareer(setLineupPin(career, playerId, mode));
      setNotice(
        mode === 'none'
          ? `${career.players[playerId]?.name ?? '선수'} 선수의 타순 고정을 해제했습니다.`
          : `${career.players[playerId]?.name ?? '선수'} 선수를 고정했습니다. 자동 배치를 눌러도 그대로 유지됩니다.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '타순 고정 실패');
    }
  };

  const handleChangePitcherRole = (playerId: string, role: AssignablePitcherRole) => {
    try {
      onUpdateCareer(changePitcherRole(career, playerId, role));
      setNotice(`${career.players[playerId]?.name ?? '선수'} 선수의 보직을 '${role}'(으)로 변경했습니다.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '보직 변경 실패');
    }
  };

  const teamId = career.playerTeamId;
  const teamState = career.teams[teamId];
  const currentDateIso = useMemo(() => getCurrentCareerDate(career).isoDate, [career]);
  const { myPlayers, departedFaPlayers } = useMemo(() => {
    const mine: Player[] = [];
    const departed: Player[] = [];
    for (const p of Object.values(career.players)) {
      if (p.rosterTier === 'FA') {
        if (
          p.category === '국내' &&
          !p.releasedAfter2026 &&
          !p.releaseNote &&
          Boolean(p.contract.isFAEligible || p.faApproved2027Grade) &&
          (p.formerTeamId ?? p.teamId) === teamId
        ) {
          departed.push(p);
        }
      } else if (
        p.teamId === teamId &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보'
      ) {
        mine.push(p);
      }
    }
    return { myPlayers: mine, departedFaPlayers: departed };
  }, [career.players, teamId]);

  const { firstTeamCount, futuresCount, devCount, activeCount, injuredPlayers, trainingPendingCount } =
    useMemo(() => {
      let first = 0;
      let futures = 0;
      let dev = 0;
      let active = 0;
      let pendingTrain = 0;
      const injured: Player[] = [];
      for (const p of myPlayers) {
        if (p.rosterTier === '1군') {
          first++;
          if (p.gameDayActive) active++;
        } else if (p.rosterTier === '2군') {
          futures++;
        } else if (p.rosterTier === '육성') {
          dev++;
        }
        if (p.injury) injured.push(p);
        if (p.rosterTier !== '제외후보' && !followsTrainingRecommendation(p.trainingFocus, computeRecommendedTrainingFocus(p).focus)) {
          pendingTrain++;
        }
      }
      return {
        firstTeamCount: first,
        futuresCount: futures,
        devCount: dev,
        activeCount: active,
        injuredPlayers: injured,
        trainingPendingCount: pendingTrain,
      };
    }, [myPlayers]);

  const recommendedMoves = useMemo(() => getRecommendedRosterMoves(career), [career]);
  const releaseRecommendations = useMemo(() => getRecommendedReleaseCandidates(career, 6), [career]);

  const { lineupPlayers, benchHitters, rotationPitchers, bullpenPitchers } = useMemo(() => {
    const lineupSet = new Set(teamState.lineupOrder);
    const rotationSet = new Set(teamState.rotationOrder);
    const lineup = teamState.lineupOrder
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p));
    // 투타겸업(자동 겸업) 선수는 투수여도 벤치 야수로 표시 (엔진 타순 배치 가능 조건과 동일)
    const bench = myPlayers.filter(
      (p) =>
        (p.role === '타자' || (Boolean(p.isTwoWay) && p.twoWayMode !== 'MANUAL')) &&
        p.rosterTier === '1군' &&
        !lineupSet.has(p.id)
    );
    const rotation = teamState.rotationOrder
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p));
    const rawBp = myPlayers.filter(
      (p) => p.role === '투수' && p.rosterTier === '1군' && !rotationSet.has(p.id)
    );
    const bpOrderIdx = new Map(teamState.bullpenOrder.map((id, i) => [id, i]));
    const bp = [...rawBp].sort(
      (a, b) => (bpOrderIdx.get(a.id) ?? 999) - (bpOrderIdx.get(b.id) ?? 999)
    );
    return {
      lineupPlayers: lineup,
      benchHitters: bench,
      rotationPitchers: rotation,
      bullpenPitchers: bp,
    };
  }, [career.players, myPlayers, teamState.lineupOrder, teamState.rotationOrder, teamState.bullpenOrder]);

  // 전담포수 후보: 우리 구단 1·2군 포수 (1군 우선)
  const myCatchers = useMemo(
    () =>
      myPlayers
        .filter((p) => isCatcherCapable(p) && (p.rosterTier === '1군' || p.rosterTier === '2군'))
        .sort((a, b) => (a.rosterTier === '1군' ? 0 : 1) - (b.rosterTier === '1군' ? 0 : 1) || b.ability - a.ability),
    [myPlayers]
  );

  // 불펜을 보직별로 묶어 표시 (bIdx = 전체 불펜 순번 인덱스)
  const bullpenRoleGroups = useMemo(
    () =>
      ALL_BULLPEN_ROLES.map((role) => ({
        role,
        members: bullpenPitchers
          .map((player, bIdx) => ({ player, bIdx }))
          .filter((x) => normalizeBullpenRole(x.player.pitchRole) === role),
      })).filter((g) => g.members.length > 0),
    [bullpenPitchers]
  );

  /** 불펜 드래그: 같은 보직이면 순위 이동, 다른 보직 칸에 놓으면 보직도 함께 변경 */
  const handleBullpenDrop = (fromIdx: number, toIdx: number) => {
    const moved = bullpenPitchers[fromIdx];
    const target = bullpenPitchers[toIdx];
    if (!moved || !target || moved.id === target.id) return;
    const targetRole = normalizeBullpenRole(target.pitchRole);
    if (normalizeBullpenRole(moved.pitchRole) === targetRole) {
      handleReorderList('bullpen', fromIdx, toIdx);
      return;
    }
    try {
      onUpdateCareer(reorderBullpen(setTeamBullpenPitcherRole(career, moved.id, targetRole), fromIdx, toIdx));
      setNotice(`${moved.name} 투수의 불펜 보직을 [${targetRole}]로 지정했습니다.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '불펜 보직 변경 실패');
    }
  };

  const managerPreGameRec = useMemo(() => getManagerPreGameRecommendation(career), [career]);
  const optimizedLineupPreview = useMemo(() => optimizeBattingLineup(career, teamId), [career, teamId]);
  const coachFormRecs = useMemo(() => getCoachFormLineupRecommendations(career), [career]);
  const coachDevAdvice = useMemo(
    () => getCoachDevelopmentalRecommendations(career, { fogOfWarScouting }),
    [career, fogOfWarScouting]
  );

  const handleRosterAction = (
    playerId: string,
    action: {
      rosterTier?: RosterTier;
      gameDayActive?: boolean;
      trainingFocus?: TrainingFocus;
      positionTrainingTarget?: Position | null;
    }
  ): boolean => {
    try {
      setNotice(null);
      const next = updateRosterPlacement(career, playerId, action);
      onUpdateCareer(next);
      if (selectedPlayer?.id === playerId) {
        setSelectedPlayer(next.players[playerId]);
      }
      if (action.gameDayActive) {
        // 출장 정원(28명)이 가득 차 자동 교체된 선수가 있으면 안내
        const swapped = Object.values(next.players).find(
          (x) => x.id !== playerId && x.gameDayActive === false && career.players[x.id]?.gameDayActive === true
        );
        if (swapped) {
          setNotice(
            `${next.players[playerId].name} 선수를 출장 명단에 넣고, 출장 정원 유지를 위해 ${swapped.name} 선수를 출장 제외로 바꿨습니다. (1군 등록 유지)`
          );
        }
      }
      return true;
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '엔트리 조정 중 오류가 발생했습니다.');
      return false;
    }
  };

  const handleCallUp = (playerId: string) => {
    try {
      setNotice(null);
      const next = callUpPlayer(career, playerId);
      onUpdateCareer(next);
      if (selectedPlayer?.id === playerId) setSelectedPlayer(next.players[playerId]);
      setNotice(`${next.players[playerId].name} 선수를 1군 엔트리로 콜업했습니다.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '콜업 처리 오류');
    }
  };

  const handleDemote = (playerId: string) => {
    try {
      setNotice(null);
      const next = demotePlayer(career, playerId);
      onUpdateCareer(next);
      if (selectedPlayer?.id === playerId) setSelectedPlayer(next.players[playerId]);
      setNotice(`${next.players[playerId].name} 선수를 2군으로 강등(말소)했습니다.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '강등 처리 오류');
    }
  };

  const handleRecruitDevCandidate = (candidateId: string) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot, player } = recruitDevelopmentalCandidate(
        career,
        candidateId
      );
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice(
        `${player.name} (${player.position} · #${player.uniformNumber}) 육성선수 신규 영입이 완료되었습니다.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '육성선수 영입 오류');
    }
  };

  const handleConvertDevPlayer = (playerId: string) => {
    try {
      setNotice(null);
      setConfirmReleaseDevId(null);
      const next = convertDevelopmentalPlayer(career, playerId);
      onUpdateCareer(next);
      const converted = next.players[playerId];
      if (selectedPlayer?.id === playerId && converted) {
        setSelectedPlayer(converted);
      }
      setNotice(
        `${converted?.name ?? '육성선수'} 선수를 정식선수(2군 · #${converted?.uniformNumber ?? '-'})로 전환했습니다.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '정식선수 전환 오류');
    }
  };

  const handleReleaseDevPlayer = (playerId: string) => {
    if (confirmReleaseDevId !== playerId) {
      setConfirmReleaseDevId(playerId);
      return;
    }
    try {
      setNotice(null);
      setConfirmReleaseDevId(null);
      const targetName = career.players[playerId]?.name ?? '육성선수';
      const { nextCareer, backupSnapshot } = releaseDevelopmentalPlayer(career, playerId);
      onUpdateCareer(nextCareer, backupSnapshot);
      if (selectedPlayer?.id === playerId) {
        setSelectedPlayer(null);
      }
      setNotice(`${targetName} 육성선수를 위약금 없이 자유 방출했습니다.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '육성선수 방출 오류');
    }
  };

  const handleApplyBatchTraining = () => {
    const { nextCareer, summary } = applyRecommendedTrainingBatch(career);
    onUpdateCareer(nextCareer);
    if (selectedPlayer) {
      setSelectedPlayer(nextCareer.players[selectedPlayer.id] ?? null);
    }
    setNotice(summary);
  };

  const handleMeeting = (playerId: string, action: GmMeetingAction) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot, summary } = conductGmPlayerMeeting(
        career,
        playerId,
        action
      );
      onUpdateCareer(nextCareer, backupSnapshot);
      setSelectedPlayer(nextCareer.players[playerId]);
      setNotice(summary);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '선수 면담을 진행할 수 없습니다.');
    }
  };

  const handleDispatchOverseasTraining = (
    playerId: string,
    programId: OverseasTrainingRecord['programId']
  ) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = sendPlayerToOverseasTraining(career, playerId, programId);
      onUpdateCareer(nextCareer, backupSnapshot);
      const p = nextCareer.players[playerId];
      if (selectedPlayer?.id === playerId && p) {
        setSelectedPlayer(p);
      }
      const prog = OVERSEAS_TRAINING_PROGRAMS.find((x) => x.id === programId);
      const latestRec = nextCareer.overseasTrainings?.[0];
      const summarySuffix =
        latestRec?.playerId === playerId && latestRec.status === '복귀완료' && latestRec.resultSummary
          ? ` — ${latestRec.resultSummary}`
          : '';
      setNotice(
        `${p.name} 선수를 [${prog?.name ?? '해외연수'}]에 파견했습니다 (-${prog?.costBillion ?? 0}억 원)${summarySuffix}.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '해외연수 파견 오류');
    }
  };

  const handleReleaseRecommendedPlayer = (playerId: string) => {
    try {
      setNotice(null);
      const pl = career.players[playerId];
      if (!pl) return;
      const res =
        pl.rosterTier === '육성'
          ? releaseDevelopmentalPlayer(career, playerId)
          : pl.category === '외국인' || pl.category === '아시아쿼터'
            ? releaseForeignPlayer(career, playerId)
            : releaseDomesticPlayerToWaiver(career, playerId);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      if (selectedPlayer?.id === playerId) setSelectedPlayer(null);
      setNotice(
        pl.rosterTier === '육성'
          ? `${pl.name} 육성선수를 자유계약 방출 처리했습니다.`
          : `${pl.name} 선수를 방출(웨이버 공시) 처리했습니다.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '방출 처리 오류');
    }
  };

  const handleReleaseAllRecommended = () => {
    if (releaseRecommendations.length === 0) return;
    let cur = career;
    const backup = cloneCareerState(career);
    const releasedNames: string[] = [];
    for (const rec of releaseRecommendations) {
      const pl = cur.players[rec.player.id];
      if (!pl) continue;
      try {
        const res =
          pl.rosterTier === '육성'
            ? releaseDevelopmentalPlayer(cur, pl.id)
            : pl.category === '외국인' || pl.category === '아시아쿼터'
              ? releaseForeignPlayer(cur, pl.id)
              : releaseDomesticPlayerToWaiver(cur, pl.id);
        cur = res.nextCareer;
        releasedNames.push(pl.name);
      } catch {
        // skip if roster guard stops release
      }
    }
    if (releasedNames.length > 0) {
      onUpdateCareer(cur, backup);
      setSelectedPlayer(null);
      setNotice(`방출 추천 선수 ${releasedNames.length}명 일괄 방출 완료: ${releasedNames.join(', ')}`);
    } else {
      setNotice('현재 방출 가능한 선수가 없습니다.');
    }
  };

  const overseasCandidates = myPlayers
    .filter(
      (p) =>
        p.rosterTier !== '제외후보' &&
        !isMilitaryServing(p.militaryStatus) &&
        !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
        !p.overseasTrainingLocation &&
        !p.injury
    )
    .sort((a, b) => {
      const scoreA = (a.form <= -1 ? 40 - a.form * 10 : 0) + (a.age <= 25 ? 20 : 0) + (a.potential - a.ability);
      const scoreB = (b.form <= -1 ? 40 - b.form * 10 : 0) + (b.age <= 25 ? 20 : 0) + (b.potential - b.ability);
      return scoreB - scoreA;
    })
    .slice(0, 8);

  const activeOverseas = (career.overseasTrainings ?? []).filter(
    (r) => r.teamId === teamId && r.status === '연수중'
  );
  const completedOverseas = (career.overseasTrainings ?? []).filter(
    (r) => r.teamId === teamId && r.status === '복귀완료'
  );

  const tradeBlockIds = useMemo(
    () =>
      (career.tradeBlock?.playerIds ?? []).filter((id) => {
        const pl = career.players[id];
        return Boolean(
          pl &&
            pl.teamId === teamId &&
            pl.rosterTier !== '은퇴' &&
            pl.rosterTier !== '해외이적' &&
            pl.rosterTier !== 'FA' &&
            pl.rosterTier !== '제외후보'
        );
      }),
    [career.tradeBlock?.playerIds, career.players, teamId]
  );
  const tradeBlockIdSet = useMemo(() => new Set(tradeBlockIds), [tradeBlockIds]);

  const handleToggleTradeBlock = (playerId: string) => {
    try {
      setNotice(null);
      const { nextCareer, added } = togglePlayerOnTradeBlock(career, playerId);
      onUpdateCareer(nextCareer);
      if (selectedPlayer?.id === playerId) {
        setSelectedPlayer(nextCareer.players[playerId]);
      }
      const targetName = nextCareer.players[playerId]?.name ?? '선수';
      const countNow = (nextCareer.tradeBlock?.playerIds ?? []).length;
      setNotice(
        added
          ? `${targetName} 선수를 트레이드 블록(매물 공개 · ${countNow}/${MAX_TRADE_BLOCK_PLAYERS}명)에 등록했습니다.`
          : `${targetName} 선수를 트레이드 블록에서 제외했습니다.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '트레이드 블록 설정 오류');
    }
  };

  const handleToggleTradeLock = (playerId: string) => {
    try {
      setNotice(null);
      const { nextCareer, blocked, prunedOffersCount } = togglePlayerTradeBlocked(career, playerId);
      onUpdateCareer(nextCareer);
      if (selectedPlayer?.id === playerId) {
        setSelectedPlayer(nextCareer.players[playerId]);
      }
      const targetName = nextCareer.players[playerId]?.name ?? '선수';
      setNotice(
        blocked
          ? `${targetName} 선수를 트레이드 불가로 설정했습니다.${
              prunedOffersCount > 0 ? ` (관련 타 구단 트레이드 제안 ${prunedOffersCount}건 자동 만료)` : ''
            }`
          : `${targetName} 선수의 트레이드 불가 설정을 해제했습니다.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '트레이드 불가 설정 오류');
    }
  };

  const handleToggleSort = (
    key: 'uniformNumber' | 'name' | 'salary' | 'position' | 'age' | 'ability' | 'potential' | 'form' | 'perf' | 'rosterTier'
  ) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      const defaultAsc =
        key === 'uniformNumber' || key === 'name' || key === 'position' || key === 'age' || key === 'rosterTier';
      setSortDir(defaultAsc ? 'asc' : 'desc');
    }
  };

  /** 투타겸업 선수는 야수·투수 양쪽 목록에 모두 표시 */
  const matchesRosterRole = (p: Player, role: '타자' | '투수'): boolean =>
    p.role === role || Boolean(p.isTwoWay);

  const matchesRosterPositionFilter = (p: Player, pos: Position): boolean => {
    // 투타겸업 선수의 보조 포지션(예: 투수 겸 RF / 타자 겸 SP)도 포지션 필터에 포함
    if (p.isTwoWay && p.twoWaySecondaryPosition === pos) return true;
    if (pos === 'SP') return p.role === '투수' && (p.position === 'SP' || p.pitchRole === '선발');
    if (pos === 'CL') return p.role === '투수' && (p.position === 'CL' || p.pitchRole === '마무리');
    if (pos === 'RP') {
      return (
        p.role === '투수' &&
        !(p.position === 'SP' || p.pitchRole === '선발') &&
        !(p.position === 'CL' || p.pitchRole === '마무리')
      );
    }
    return p.role === '타자' && p.position === pos;
  };

  const tierPlayers = useMemo(
    () => myPlayers.filter((p) => (tierFilter === 'ALL' ? true : p.rosterTier === tierFilter)),
    [myPlayers, tierFilter]
  );

  const POS_SORT_ORDER: Record<Position, number> = {
    SP: 1,
    RP: 2,
    CL: 3,
    C: 4,
    '1B': 5,
    '2B': 6,
    '3B': 7,
    SS: 8,
    LF: 9,
    CF: 10,
    RF: 11,
    DH: 12,
  };
  const TIER_SORT_ORDER: Record<string, number> = {
    '1군': 1,
    '2군': 2,
    육성: 3,
    대기: 4,
  };

  const filteredRoster = useMemo(() => {
    const base = tierPlayers.filter((p) => {
      if (roleFilter !== 'ALL' && !matchesRosterRole(p, roleFilter)) return false;
      if (positionFilter !== 'ALL' && !matchesRosterPositionFilter(p, positionFilter)) return false;
      return true;
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'uniformNumber': {
          const ua = a.uniformNumber ?? 9999;
          const ub = b.uniformNumber ?? 9999;
          cmp = ua - ub;
          break;
        }
        case 'name':
          cmp = a.name.localeCompare(b.name, 'ko');
          break;
        case 'salary': {
          const sa = a.contract.currency === 'USD' ? (a.contract.annualSalary / 1_000_000) * 14 : a.contract.annualSalary;
          const sb = b.contract.currency === 'USD' ? (b.contract.annualSalary / 1_000_000) * 14 : b.contract.annualSalary;
          cmp = sa - sb;
          break;
        }
        case 'position':
          cmp = (POS_SORT_ORDER[a.position] ?? 99) - (POS_SORT_ORDER[b.position] ?? 99);
          break;
        case 'age':
          cmp = a.age - b.age;
          break;
        case 'ability':
          cmp = a.ability - b.ability;
          break;
        case 'potential':
          cmp = a.potential - b.potential;
          break;
        case 'form':
          cmp = a.form - b.form;
          break;
        case 'perf':
          cmp = getSeasonPerformanceScore(a) - getSeasonPerformanceScore(b);
          break;
        case 'rosterTier':
          cmp = (TIER_SORT_ORDER[a.rosterTier] ?? 99) - (TIER_SORT_ORDER[b.rosterTier] ?? 99);
          break;
      }
      if (cmp !== 0) return cmp * dir;
      return b.ability - a.ability || a.name.localeCompare(b.name, 'ko');
    });
  }, [tierPlayers, roleFilter, positionFilter, sortKey, sortDir]);

  const rosterLimits = getKboFirstTeamRosterLimits(career);

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <div className="gm-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 shrink-0">
            <TeamLogo teamId={teamId} size="md" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-base font-extrabold tracking-tight flex-wrap">
              <Users className="w-4 h-4 team-accent-text" />
              <span>{KBO_TEAMS[teamId].name} 선수단 · 타순 · 육성</span>
              {rosterLimits.isExpandedPeriod && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                  9월 확대 엔트리 (등록 {rosterLimits.maxRegistered} · 출장 {rosterLimits.maxGameDayActive})
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-stats mt-0.5">
              <span>1군 등록 <strong className="text-slate-800 dark:text-slate-200">{firstTeamCount}</strong>/{rosterLimits.maxRegistered}명</span>
              <span>·</span>
              <span>2군 <strong className="text-slate-800 dark:text-slate-200">{futuresCount}</strong>명</span>
              <span>·</span>
              <span>육성 <strong className="text-slate-800 dark:text-slate-200">{devCount}</strong>명</span>
              <span>·</span>
              <span>당일 출장 <strong className="text-slate-800 dark:text-slate-200">{activeCount}</strong>/{rosterLimits.maxGameDayActive}명</span>
              <span>·</span>
              <span className={injuredPlayers.length > 0 ? 'text-rose-600 dark:text-rose-400 font-bold' : ''}>
                부상 {injuredPlayers.length}명
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/70 p-1 text-xs self-start">
          {[
            { id: 'lineup', label: '고정 타순 · 투수진' },
            { id: 'roster', label: `1군·2군·육성 (${firstTeamCount + futuresCount + devCount})` },
            { id: 'growth', label: `성장·훈련 (${career.growthLogs.filter((g) => g.teamId === teamId).length})` },
            { id: 'injuries', label: `부상자 (${injuredPlayers.length})` },
            { id: 'numbers', label: '등번호' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as 'lineup' | 'roster' | 'growth' | 'injuries' | 'numbers')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                subTab === t.id
                  ? 'team-accent-bg shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Captain & Team Leadership Bar (#3) */}
      {(() => {
        const lead = teamState.leadership;
        const firstTeamDomestic = myPlayers.filter((p) => p.rosterTier === '1군' && p.category === '국내');
        const currentCaptain = lead?.captainPlayerId ? career.players[lead.captainPlayerId] : null;
        const actingCaptain = lead?.actingCaptainPlayerId
          ? career.players[lead.actingCaptainPlayerId]
          : null;
        const capFran = currentCaptain ? evaluateFranchiseStar(career, currentCaptain) : null;
        return (
          <div className="gm-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-bold text-slate-900 dark:text-white">
                선수단 주장:{' '}
                <span className="text-indigo-600 dark:text-indigo-400">
                  {currentCaptain
                    ? `${currentCaptain.name} (${currentCaptain.position} · 만 ${currentCaptain.age}세${
                        capFran && capFran.tier !== '일반' ? ` · ${capFran.tier}` : ''
                      })`
                    : '미선임'}
                </span>
              </span>
              {actingCaptain && (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-sky-700 dark:text-sky-300 font-bold text-[11px]">
                  임시 주장: {actingCaptain.name} ({lead?.actingCaptainReason ?? '주장 이탈 대행'})
                </span>
              )}
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="font-mono-stats text-slate-600 dark:text-slate-300">
                베테랑 리더십 <strong className="text-slate-900 dark:text-white">{lead?.veteranLeadership ?? 74}</strong> · 감독 관계{' '}
                <strong className="text-slate-900 dark:text-white">{lead?.managerRelation ?? 76}</strong> · 신인 적응{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  +{(lead?.rookieAdaptationBonus ?? 2)}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-semibold text-slate-500">주장 선임:</span>
              <select
                value={lead?.captainPlayerId ?? ''}
                onChange={(e) => {
                  if (!e.target.value) return;
                  try {
                    const { nextCareer, backupSnapshot } = setTeamCaptain(career, e.target.value);
                    onUpdateCareer(nextCareer, backupSnapshot);
                    setNotice(`${nextCareer.players[e.target.value]?.name} 선수를 새 선수단 주장으로 선임했습니다.`);
                  } catch (err) {
                    setNotice(err instanceof Error ? err.message : '주장 선임 오류');
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold text-xs shadow-2xs"
              >
                <option value="">주장 선택</option>
                {firstTeamDomestic.map((p) => {
                  const ft = evaluateFranchiseStar(career, p).tier;
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.position} · {p.age}세 · OVR {p.ability}{ft !== '일반' ? ` · ${ft}` : ''})
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        );
      })()}

      {(() => {
        const myPendingRookies = (career.pendingDraftedRookies ?? []).filter(
          (e) => e.player.teamId === career.playerTeamId
        );
        if (myPendingRookies.length === 0) return null;
        const joinYr = myPendingRookies[0].joinSeason;
        return (
          <div className="p-3 rounded-xl border border-indigo-500/35 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-indigo-800 dark:text-indigo-200">
                🎓 {joinYr} 신인 드래프트 입단 예정 선수 ({myPendingRookies.length}명)
              </div>
              <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                {career.season}시즌 종료(오프시즌 진입) 후 2군 정식 합류 · 정확한 능력치는 합류 후 확정 공개
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {myPendingRookies.map(({ player: rp }) => {
                const matchedCand = (career.draftState?.candidates ?? []).find(
                  (c) =>
                    (rp.rookieInfo?.draftId !== undefined && c.id === rp.rookieInfo.draftId) ||
                    (c.name === rp.name && c.position === rp.position && c.draftedBy === career.playerTeamId)
                );
                const rangeDisp = getDraftCandidateDisplayRange(career.careerId, {
                  id: matchedCand?.id ?? rp.rookieInfo?.draftId ?? ((rp.rookieInfo?.round ?? 5) * 10),
                  ability: matchedCand?.ability ?? rp.ability,
                  potential: matchedCand?.potential ?? rp.potential,
                  scoutedAbility: matchedCand?.scoutedAbility ?? rp.ability,
                  scoutedPotential: matchedCand?.scoutedPotential ?? rp.potential,
                  scoutAccuracy: matchedCand?.scoutAccuracy,
                });
                const ratingLabel = career.editorRevealAllRatings
                  ? `${rp.ability}/${rp.potential}`
                  : `${rangeDisp.ovrText}/${rangeDisp.potText}`;
                return (
                  <span
                    key={rp.id}
                    title={
                      career.editorRevealAllRatings
                        ? '에디터 전체 공개 모드'
                        : `드래프트 스카우트 추정 범위 (${rangeDisp.tierNote}) · 다음 시즌 정식 합류 후 확정 공개`
                    }
                    className="px-2 py-0.5 rounded bg-white/85 dark:bg-slate-900/80 border border-indigo-200/80 dark:border-indigo-800/70 font-mono-stats text-slate-700 dark:text-slate-200"
                  >
                    <strong className="text-indigo-700 dark:text-indigo-300">
                      {rp.rookieInfo?.pickNotation ?? '신인'}
                    </strong>{' '}
                    <span className="font-sans font-bold">{rp.name}</span> ({rp.position} · {ratingLabel})
                  </span>
                );
              })}
            </div>
          </div>
        );
      })()}

      {notice && (
        <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs font-medium text-amber-800 dark:text-amber-300">
          {notice}
        </div>
      )}

      {/* TAB 1: Vertical 1-line Lineup + Rotation */}
      {subTab === 'lineup' && (
        <div className="space-y-4">
          <RosterPresetPanel career={career} onUpdateCareer={onUpdateCareer} onNotify={setNotice} />

          {/* #11: Manager Pre-Game Lineup & Rotation Recommendation */}
          <div className="border team-accent-surface rounded-xl p-4 space-y-2.5 text-xs shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold team-accent-text flex flex-wrap items-center gap-1.5">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>경기 전 {managerPreGameRec.managerName} 감독 타순 · 선발 로테이션 추천</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                  {managerPreGameRec.tacticalStyle}
                </span>
                {managerPreGameRec.opponentStarterLabel && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                    vs {managerPreGameRec.opponentStarterLabel}
                  </span>
                )}
                {managerPreGameRec.isPostseason && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                    가을야구 {managerPreGameRec.recommendedRotation.length}선발
                  </span>
                )}
                {typeof managerPreGameRec.lineupProductionScore === 'number' && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono-stats font-bold">
                    타선 {managerPreGameRec.lineupProductionScore}점
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!managerPreGameRec.hasLineupDiff}
                  onClick={() => {
                    onUpdateCareer(applyManagerPreGameRecommendation(career, 'lineup'));
                    setNotice(`${managerPreGameRec.managerName} 감독 추천 선발 타순(DH 포함)을 적용했습니다.`);
                  }}
                  className="px-2.5 py-1 rounded team-accent-outline font-bold disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {managerPreGameRec.hasLineupDiff ? '추천 타순 적용' : '타순 최적 유지중'}
                </button>
                <button
                  type="button"
                  disabled={!managerPreGameRec.hasRotationDiff}
                  onClick={() => {
                    onUpdateCareer(applyManagerPreGameRecommendation(career, 'rotation'));
                    setNotice(
                      `${managerPreGameRec.managerName} 감독 추천 ${managerPreGameRec.recommendedRotation.length}선발 로테이션을 적용했습니다.`
                    );
                  }}
                  className="px-2.5 py-1 rounded team-accent-outline font-bold disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {managerPreGameRec.hasRotationDiff ? '추천 선발 적용' : '선발 최적 유지중'}
                </button>
                <button
                  type="button"
                  disabled={!managerPreGameRec.hasLineupDiff && (!managerPreGameRec.hasRotationDiff || Boolean(teamState.rotationLockedByUser))}
                  onClick={() => {
                    onUpdateCareer(applyManagerPreGameRecommendation(career, 'both'));
                    setNotice(
                      teamState.rotationLockedByUser
                        ? `${managerPreGameRec.managerName} 감독 추천 타순을 적용했습니다. (선발 로테이션은 단장 편성 고정 상태라 그대로 유지)`
                        : `${managerPreGameRec.managerName} 감독 추천 타순과 선발 로테이션을 일괄 적용했습니다.`
                    );
                  }}
                  title={
                    teamState.rotationLockedByUser
                      ? '단장 편성 선발 로테이션이 고정되어 있어 타순만 적용됩니다'
                      : '감독 추천 타순과 선발 로테이션을 함께 적용합니다'
                  }
                  className="px-3 py-1 rounded team-accent-btn font-bold disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {teamState.rotationLockedByUser ? '타순 적용 (선발 고정 유지)' : '타순·선발 일괄 적용'}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">{managerPreGameRec.briefing}</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">주전 체력 안배</span>
              <div className="inline-flex rounded border border-slate-300 dark:border-slate-700 overflow-hidden">
                {LINEUP_REST_POLICIES.map((opt) => {
                  const active = (career.lineupRestPolicy ?? '균형') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateCareer({ ...career, lineupRestPolicy: opt.value })}
                      className={`px-2.5 py-1 font-bold ${active ? 'team-accent-btn' : 'bg-white dark:bg-slate-900'}`}
                    >
                      {opt.value}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-300">
                {LINEUP_REST_POLICIES.find((o) => o.value === (career.lineupRestPolicy ?? '균형'))?.desc}
              </span>
              {career.phase !== 'OFFSEASON' &&
                Object.values(career.players).filter(
                  (p) =>
                    p.teamId === career.playerTeamId &&
                    p.rosterTier === '1군' &&
                    !p.injury &&
                    (p.position === 'C' || p.secondaryPositions?.includes('C'))
                ).length < 2 && (
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    1군에 백업 포수가 없어 주전 포수를 쉬게 할 수 없습니다.
                  </span>
                )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {managerPreGameRec.recommendedLineup.map((item) => {
                const batShort = item.bats === '좌타' ? '좌' : item.bats === '양타' ? '양' : '우';
                return (
                  <span
                    key={item.playerId}
                    title={`${item.order}번 적합도 ${item.slotScore}점 · ${item.reason}${item.opsLabel ? ` · ${item.opsLabel}` : ''}`}
                    className={`px-2 py-0.5 rounded border font-mono-stats text-[11px] ${
                      item.changedFromCurrent
                        ? 'border-sky-500/70 bg-sky-500/10 text-sky-900 dark:text-sky-100 font-bold'
                        : item.assignedPosition === 'DH'
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200 font-bold'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {item.order}. {item.playerName}
                    <span className="text-[10px] text-slate-400 ml-0.5">{batShort}</span> (
                    {item.assignedPosition === 'DH' && item.naturalPosition !== 'DH'
                      ? `${item.naturalPosition}→DH`
                      : item.assignedPosition}
                    )
                    {item.changedFromCurrent && (
                      <span className="ml-1 text-[9px] text-sky-600 dark:text-sky-300 font-sans">변경</span>
                    )}
                  </span>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-stats text-slate-500">
              <span className="font-sans font-bold text-slate-700 dark:text-slate-300">
                추천 선발진({managerPreGameRec.recommendedRotation.length}인):
              </span>
              {managerPreGameRec.recommendedRotation.map((sp) => {
                const restLabel = sp.restDays >= 10 ? '충분휴식' : `${sp.restDays}일휴식`;
                return (
                  <span
                    key={sp.playerId}
                    title={`${sp.reason} · ${sp.eraLabel} · 체력 ${sp.stamina} · ${restLabel}`}
                    className={`px-2 py-0.5 rounded border ${
                      sp.isNextStarter
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-bold'
                        : sp.changedFromCurrent
                          ? 'border-sky-500/60 bg-sky-500/10 text-sky-800 dark:text-sky-200 font-semibold'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {sp.slot}선발 {sp.playerName}
                    <span className="text-[10px] opacity-75 ml-0.5">
                      ({sp.throwsLabel === '좌투' ? '좌' : '우'}·{sp.ability}·{sp.eraLabel})
                    </span>
                    {sp.isNextStarter && (
                      <span className="ml-1 px-1 py-px rounded bg-emerald-600 text-white text-[9px] font-sans">
                        다음등판·{restLabel}
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
            {(managerPreGameRec.lineupChangeNotes.length > 0 ||
              managerPreGameRec.rotationChangeNotes.length > 0) && (
              <div className="text-[10px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5 border-t border-slate-200/70 dark:border-slate-800">
                {managerPreGameRec.lineupChangeNotes.map((note, idx) => (
                  <span key={`rln-${idx}`}>· {note}</span>
                ))}
                {managerPreGameRec.rotationChangeNotes.map((note, idx) => (
                  <span key={`rrn-${idx}`}>· {note}</span>
                ))}
              </div>
            )}
          </div>

          {/* #8: Coach Form-Based Starter In/Out Recommendations */}
          {coachFormRecs.length > 0 && (
            <div className="border border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/15 rounded-md p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-extrabold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" />
                  <span>코치 컨디션·폼 기반 선발 기용 / 제외 추천 ({coachFormRecs.length}건)</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const { nextCareer, appliedCount } = applyAllCoachFormRecommendations(career);
                    onUpdateCareer(nextCareer);
                    setNotice(`코치 폼 추천 ${appliedCount}건을 선발 라인업·로테이션에 일괄 반영했습니다.`);
                  }}
                  className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                >
                  폼 추천 일괄 적용 ({coachFormRecs.length}건)
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {coachFormRecs.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900">
                          {rec.coachRole} {rec.coachName}
                        </span>
                        <span className="text-rose-600 dark:text-rose-400">
                          제외: {rec.outPlayerName} ({rec.outPlayerForm >= 0 ? `+${rec.outPlayerForm}` : rec.outPlayerForm})
                        </span>
                        <span>→</span>
                        <span className="text-emerald-700 dark:text-emerald-400">
                          기용: {rec.inPlayerName} (+{rec.inPlayerForm})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {rec.outReason} · {rec.inReason}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCareer(applyCoachFormRecommendation(career, rec));
                        setNotice(`${rec.outPlayerName} → ${rec.inPlayerName} 선발 교체를 완료했습니다.`);
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shrink-0"
                    >
                      즉시 교체
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Strict Vertical 1~9 Lineup */}
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold">선발 타순 (1~9번 세로 고정형)</h3>
                  <span className="text-[11px] text-slate-500">포지션 중복 불가(1자리 1포지션·DH 허용) · 벤치 교체 · 타순 조정</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowOptimizerPreview((v) => !v)}
                    className="px-2.5 py-1 rounded border border-indigo-500/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 text-[11px] font-bold"
                  >
                    {showOptimizerPreview ? '기준표 닫기' : '타순 기준표·미리보기'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const { nextCareer, backupSnapshot, result } = applyOptimizedBattingLineup(career, teamId);
                        onUpdateCareer(nextCareer, backupSnapshot);
                        setNotice(`타순 자동 배치 완료${lineupPins.length > 0 ? ` (고정 ${lineupPins.length}명 유지)` : ''} — ${result.summary}`);
                      } catch (err) {
                        setNotice(err instanceof Error ? err.message : '타순 자동 최적화 실패');
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {lineupPins.length > 0 ? '고정 제외 자동 배치' : '타순 자동 배치'}
                  </button>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"
                data-testid="lineup-pin-strip"
              >
                <Lock className="w-3 h-3 shrink-0" />
                {lineupPins.length === 0 ? (
                  <span>선수 줄의 [고정▾]에서 순번·위치를 고정하면, 자동 배치가 그 선수는 두고 나머지만 채웁니다.</span>
                ) : (
                  <>
                    {lineupPins.map((pin) => {
                      const pinned = career.players[pin.playerId];
                      const label = [pin.order !== undefined ? `${pin.order}번` : '', pin.position ?? '']
                        .filter(Boolean)
                        .join(' · ');
                      const outside = !teamState.lineupOrder.includes(pin.playerId);
                      return (
                        <button
                          key={pin.playerId}
                          type="button"
                          onClick={() => handleSetLineupPin(pin.playerId, 'none')}
                          title={outside ? '현재 선발 라인업에 없습니다. 클릭하면 고정 해제' : '클릭하면 고정 해제'}
                          className="px-1.5 py-0.5 rounded border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold"
                        >
                          {pinned?.name ?? '선수'} {label}
                          {outside ? ' (라인업 밖)' : ''} ✕
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCareer(clearLineupPins(career));
                        setNotice('타순 고정을 모두 해제했습니다.');
                      }}
                      className="underline hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      전체 해제
                    </button>
                  </>
                )}
              </div>

              {showOptimizerPreview && (
                <div className="border border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/20 rounded-md p-3 space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-indigo-800 dark:text-indigo-200">
                        1~9번 타순 적합도 분석표 (테이블세터 · 클린업 · 하위연결)
                      </span>
                      {optimizedLineupPreview.tacticalStyle && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                          감독 성향: {optimizedLineupPreview.tacticalStyle}
                        </span>
                      )}
                      {optimizedLineupPreview.opponentStarterLabel && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold text-[10px]">
                          vs {optimizedLineupPreview.opponentStarterLabel}
                        </span>
                      )}
                      {typeof optimizedLineupPreview.lineupProductionScore === 'number' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono-stats font-bold text-[10px]">
                          타선 생산력 {optimizedLineupPreview.lineupProductionScore}/100
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const { nextCareer, backupSnapshot, result } = applyOptimizedBattingLineup(career, teamId);
                          onUpdateCareer(nextCareer, backupSnapshot);
                          setShowOptimizerPreview(false);
                          setNotice(`타순 자동 배치 완료${lineupPins.length > 0 ? ` (고정 ${lineupPins.length}명 유지)` : ''} — ${result.summary}`);
                        } catch (err) {
                          setNotice(err instanceof Error ? err.message : '타순 자동 최적화 실패');
                        }
                      }}
                      className="px-2.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                    >
                      추천 타순 즉시 적용
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px]">
                      <thead className="text-slate-500 border-b border-indigo-200 dark:border-indigo-900">
                        <tr>
                          <th className="py-1 px-1.5 text-left">타순</th>
                          <th className="py-1 px-1.5 text-left">구간 · 역할</th>
                          <th className="py-1 px-1.5 text-left">추천 선수</th>
                          <th className="py-1 px-1.5 text-left">포지션</th>
                          <th className="py-1 px-1.5 text-right">적합도</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-indigo-100 dark:divide-indigo-950/60">
                        {optimizedLineupPreview.slots.map((slot) => (
                          <tr key={slot.order}>
                            <td className="py-1 px-1.5 font-mono-stats font-bold text-indigo-700 dark:text-indigo-300">
                              {slot.order}번
                            </td>
                            <td className="py-1 px-1.5">
                              <div className="flex items-center gap-1">
                                <span
                                  className={`px-1 py-px rounded text-[9px] font-bold ${
                                    slot.order <= 2
                                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                      : slot.order <= 5
                                      ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300'
                                      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {slot.tierLabel ?? getBattingOrderTier(slot.order)}
                                </span>
                                <span className="font-semibold text-slate-800 dark:text-slate-200">{slot.roleTitle}</span>
                              </div>
                              <div className="text-[10px] text-slate-500">{slot.keyFactors}</div>
                            </td>
                            <td className="py-1 px-1.5">
                              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                                <span>{slot.playerName}</span>
                                {slot.bats && (
                                  <span className="text-[9px] font-normal text-slate-500">({slot.bats})</span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-500">{slot.reason}</div>
                            </td>
                            <td className="py-1 px-1.5 font-mono-stats font-semibold">
                              {slot.assignedPosition === 'DH' && slot.naturalPosition !== 'DH'
                                ? `${slot.naturalPosition}→DH`
                                : slot.assignedPosition}
                            </td>
                            <td className="py-1 px-1.5 text-right font-mono-stats font-bold text-indigo-700 dark:text-indigo-300">
                              {Math.round(slot.slotScore)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 선발 타자 9포지션 실시간 검증 & 중복 보정 스트립 */}
              {(() => {
                const lineupValidation = validateStartingLineup(career, teamId);
                const posCounts = new Map<Position, number>();
                for (const lp of lineupPlayers) {
                  const ap = (teamState.lineupPositions[lp.id] ?? lp.position) as Position;
                  posCounts.set(ap, (posCounts.get(ap) ?? 0) + 1);
                }
                return (
                  <div
                    className={`rounded-md border px-3 py-2 text-[11px] space-y-1.5 ${
                      lineupValidation.isValid
                        ? 'border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-rose-500/50 bg-rose-50/70 dark:bg-rose-950/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`font-bold ${
                          lineupValidation.isValid
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {lineupValidation.isValid
                          ? `✓ ${lineupValidation.summary}`
                          : `⚠ 라인업 점검 필요: ${lineupValidation.summary}`}
                      </span>
                      {!lineupValidation.isValid && (
                        <button
                          type="button"
                          onClick={() => {
                            const fixed = fixMyTeamLineupPositions(career);
                            onUpdateCareer(fixed.nextCareer, fixed.backupSnapshot);
                            setNotice(
                              fixed.report.isValid
                                ? '선발 타자 9포지션 중복·누락을 자동 수정했습니다.'
                                : `라인업 보정 완료 (${fixed.report.summary})`
                            );
                          }}
                          className="px-2.5 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                        >
                          포지션 중복 자동 수정
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                      {REQUIRED_STARTING_POSITIONS.map((reqPos) => {
                        const cnt = posCounts.get(reqPos) ?? 0;
                        return (
                          <span
                            key={reqPos}
                            className={`px-1.5 py-0.5 rounded font-mono-stats text-[10px] font-bold border ${
                              cnt === 1
                                ? 'border-emerald-400/50 bg-white/80 dark:bg-slate-900/70 text-emerald-700 dark:text-emerald-300'
                                : cnt > 1
                                  ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                  : 'border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {reqPos}
                            {cnt > 1 ? ` ×${cnt}` : cnt === 0 ? ' 누락' : ''}
                          </span>
                        );
                      })}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDiamondView((prev) => !prev)}
                        className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors cursor-pointer"
                      >
                        {showDiamondView ? '다이아몬드 뷰 접기' : '다이아몬드 뷰 열기'}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {showDiamondView && (
                <LineupDiamondView
                  career={career}
                  teamId={teamId}
                  lineupPlayers={lineupPlayers}
                  onSelectPlayer={(pid) => {
                    if (onSelectPlayer) {
                      onSelectPlayer(pid);
                    } else if (career.players[pid]) {
                      setSelectedPlayer(career.players[pid]);
                    }
                  }}
                />
              )}

              <div className="@container divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded">
                {lineupPlayers.map((p, idx) => {
                  const pos = teamState.lineupPositions[p.id] ?? p.position;
                  const samePosCount = lineupPlayers.filter(
                    (lp) => (teamState.lineupPositions[lp.id] ?? lp.position) === pos
                  ).length;
                  const isDupPosRow = samePosCount > 1;
                  const onNationalDuty = isPlayerOnNationalTeamDuty(p, career.gamesPlayed);
                  const isDhOverride = pos === 'DH' && p.position !== 'DH';
                  const isNonPrimaryField = pos !== 'DH' && pos !== p.position;
                  const slotEff = computeEffectiveFieldingAtPosition(p, pos);
                  const slotFit = evaluatePlayerSlotSuitability(career, p, idx + 1, pos);
                  const lineupStats = getPlayerSeasonBatterStats(p) ?? emptyBatterStats(false);
                  const slotTierShort = idx < 2 ? '테이블' : idx < 5 ? '클린업' : idx === 8 ? '연결' : '하위';
                  const orderedPosOptions: Position[] = [
                    ...Array.from(
                      new Set<Position>([
                        pos,
                        p.position,
                        ...(p.secondaryPositions ?? []),
                        'DH',
                        ...ALL_HITTER_LINEUP_POSITIONS,
                      ])
                    ),
                  ];
                  const sortedBenchForSlot = [...benchHitters].sort((a, b) => {
                    const profA = pos === 'DH' ? 90 : getPositionProficiency(a, pos);
                    const profB = pos === 'DH' ? 90 : getPositionProficiency(b, pos);
                    const qualA = profA >= 60 ? 1 : 0;
                    const qualB = profB >= 60 ? 1 : 0;
                    if (qualB !== qualA) return qualB - qualA;
                    return b.ability + profB * 0.2 - (a.ability + profA * 0.2);
                  });
                  const isDraggingLineup = dragItem?.kind === 'lineup' && dragItem.fromIdx === idx;
                  const isDragOverLineup =
                    dragOverSlot?.kind === 'lineup' &&
                    dragOverSlot.index === idx &&
                    dragItem?.kind === 'lineup' &&
                    dragItem.fromIdx !== idx;
                  return (
                    <div
                      key={`${p.id}-${idx}`}
                      draggable
                      onDragStart={(e) => {
                        setDragItem({ kind: 'lineup', fromIdx: idx });
                        e.dataTransfer.effectAllowed = 'move';
                        try {
                          e.dataTransfer.setData('text/plain', `lineup:${idx}`);
                        } catch {
                          // ignore restricted drag dataTransfer
                        }
                      }}
                      onDragOver={(e) => {
                        if (dragItem?.kind !== 'lineup') return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverSlot?.kind !== 'lineup' || dragOverSlot.index !== idx) {
                          setDragOverSlot({ kind: 'lineup', index: idx });
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverSlot?.kind === 'lineup' && dragOverSlot.index === idx) {
                          setDragOverSlot(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragItem?.kind === 'lineup') {
                          handleReorderList('lineup', dragItem.fromIdx, idx);
                        }
                        setDragItem(null);
                        setDragOverSlot(null);
                      }}
                      onDragEnd={() => {
                        setDragItem(null);
                        setDragOverSlot(null);
                      }}
                      data-testid="lineup-row"
                      className={`px-3 py-2 flex items-start gap-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${pickedId === p.id ? 'ui-selected' : ''} ${
                        isDraggingLineup ? 'opacity-50' : ''
                      } ${
                        isDragOverLineup
                          ? 'ring-2 ring-inset ring-orange-500/80 bg-orange-500/10'
                          : isDupPosRow
                            ? 'bg-rose-500/10'
                            : onNationalDuty
                              ? 'bg-blue-500/5'
                              : ''
                      }`}
                    >
                        <span
                          className="mt-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0"
                          title="드래그하여 다른 타순과 맞바꾸기"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => openPlayerCard(p.id)}
                          className="max-w-full overflow-hidden text-left font-bold flex items-center gap-1 @min-[480px]:gap-1.5 min-w-0 whitespace-nowrap"
                        >
                        <span className="font-mono-stats team-accent-text w-4 shrink-0">
                          {idx + 1}.
                        </span>
                        <PlayerPortrait player={p} season={career.season} size="xs" showTeamBadge={false} showSourceTag={false} />
                        <span
                          className={`px-1 py-px rounded text-[9px] font-bold shrink-0 hidden @min-[480px]:inline ${
                            idx < 2
                              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : idx < 5
                              ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300'
                              : idx === 8
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {slotTierShort}
                        </span>
                        {p.uniformNumber !== undefined && (
                          <span className="font-mono-stats text-[11px] text-slate-400 w-6 shrink-0">
                            #{p.uniformNumber}
                          </span>
                        )}
                        <span className="shrink-0">{p.name}</span>
                        <PlayerHandednessBadge player={p} />
                        <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                        <PlayerForeignFlag player={p} />
                        <span
                          title={`${idx + 1}번 타순 적합도 ${slotFit.score}/100 · ${slotFit.reason}`}
                          className={`px-1.5 py-px rounded font-mono-stats text-[10px] font-bold shrink-0 ${
                            slotFit.score >= 78
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : slotFit.score >= 65
                              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          <span className="hidden @min-[480px]:inline">적합 </span>{slotFit.score}
                        </span>
                        <span
                          title={
                            isNonPrimaryField
                              ? `${pos} 숙련도 ${slotEff.proficiency}/100 (${slotEff.tierLabel}${slotEff.penalty > 0 ? ` · 수비 -${Math.round(slotEff.penalty)}` : ''})`
                              : undefined
                          }
                          className={`text-[11px] shrink-0 ${
                            pos === 'DH'
                              ? 'font-semibold text-amber-700 dark:text-amber-400'
                              : isNonPrimaryField && slotEff.proficiency < 60
                                ? 'font-semibold text-rose-600 dark:text-rose-400'
                                : isNonPrimaryField
                                  ? 'font-semibold text-sky-600 dark:text-sky-400'
                                  : 'text-slate-500 font-normal'
                          }`}
                        >
                          {isDhOverride
                            ? `${p.position}→DH`
                            : isNonPrimaryField
                              ? `${p.position}→${pos}(${slotEff.proficiency}${slotEff.proficiency < 60 ? '⚠' : ''})`
                              : pos}
                        </span>
                        <PlayerCompactTag career={career} player={p} />
                        </button>
                        <div className="mt-1 flex flex-col gap-1">
                        <div
                          className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-stats"
                          data-testid="lineup-season-stats"
                        >
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {(lineupStats.AB ?? 0) > 0
                              ? `타율 ${formatRate3(calcAVG(lineupStats.H, lineupStats.AB))} · ${lineupStats.HR ?? 0}홈런 · ${lineupStats.RBI ?? 0}타점 · OPS ${formatRate3(calcOPS(lineupStats))}`
                              : '시즌 기록 없음'}
                          </span>
                          <span
                            data-testid="lineup-fatigue-badge"
                            title={`누적 피로도 ${Math.round(p.fatigue)}% (높을수록 타격·수비 컨디션 저하 및 부상 위험 증가)`}
                            className={`shrink-0 px-1.5 py-px rounded font-mono-stats text-[10px] font-semibold ${
                              p.fatigue >= 65
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                : p.fatigue >= 40
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            피로 {Math.round(p.fatigue)}%
                          </span>
                        </div>

                      <div className="flex flex-wrap items-center justify-end gap-0.5 min-w-0">
                        <span
                          className={`font-mono-stats mr-0.5 ${
                            p.form >= 2
                              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                              : p.form <= -2
                              ? 'text-rose-600 dark:text-rose-400 font-bold'
                              : 'text-slate-500'
                          }`}
                        >
                          {p.ability} ({p.form >= 0 ? `+${p.form}` : p.form})
                        </span>
                        <select
                          value={pos}
                          onChange={(e) => {
                            try {
                              setNotice(null);
                              const nextPos = e.target.value as Position;
                              const nextEff = computeEffectiveFieldingAtPosition(p, nextPos);
                              onUpdateCareer(setLineupSlot(career, idx, p.id, nextPos));
                              setNotice(
                                nextPos !== 'DH' && nextEff.proficiency < 60
                                  ? `${p.name} 선수를 ${nextPos}(숙련도 ${nextEff.proficiency})로 배치했습니다. 미숙 포지션 수비 페널티(-${Math.round(nextEff.penalty)})가 적용됩니다.`
                                  : `${p.name} 선수의 출전 포지션을 ${nextPos}(숙련도 ${nextEff.proficiency})로 변경했습니다.`
                              );
                            } catch (err) {
                              setNotice(err instanceof Error ? err.message : '포지션 변경 불가');
                            }
                          }}
                          title="주 포지션·보조 포지션·DH 및 비상 포지션 선택 (미숙 포지션은 수비 페널티 적용)"
                          className="px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                        >
                          {orderedPosOptions.map((hp) => {
                            const prof = hp === 'DH' ? 90 : getPositionProficiency(p, hp);
                            const tag =
                              hp === p.position
                                ? '주'
                                : hp === 'DH'
                                  ? 'DH'
                                  : prof >= 60
                                    ? `${prof}`
                                    : `${prof}⚠`;
                            return (
                              <option key={hp} value={hp}>
                                {hp === 'DH' ? 'DH' : `${hp} (${tag})`}
                              </option>
                            );
                          })}
                        </select>
                        {benchHitters.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => {
                              const newId = e.target.value;
                              if (!newId) return;
                              try {
                                setNotice(null);
                                const rep = career.players[newId];
                                const repEff = rep ? computeEffectiveFieldingAtPosition(rep, pos) : null;
                                onUpdateCareer(setLineupSlot(career, idx, newId, pos));
                                if (rep) {
                                  setNotice(
                                    repEff && pos !== 'DH' && repEff.proficiency < 60
                                      ? `${idx + 1}번 타순(${pos}): ${p.name} ↔ ${rep.name} 교체 완료 (숙련도 ${repEff.proficiency} · 미숙 페널티 -${Math.round(repEff.penalty)})`
                                      : `${idx + 1}번 타순(${pos}): ${p.name} ↔ ${rep.name} 선수를 교체했습니다.`
                                  );
                                }
                              } catch (err) {
                                setNotice(err instanceof Error ? err.message : '선발 교체 불가');
                              }
                            }}
                            title={
                              pos === 'DH'
                                ? 'DH 자리는 모든 포지션 벤치 야수로 교체 가능'
                                : `${pos} 주·보조 포지션 및 벤치 야수 교체 (숙련도 60 미만은 수비 페널티)`
                            }
                            className="px-1 py-0.5 rounded border team-accent-border bg-white dark:bg-slate-950 text-[11px] w-[58px]"
                          >
                            <option value="">교체▾</option>
                            {sortedBenchForSlot.map((bh) => {
                              const prof = pos === 'DH' ? 90 : getPositionProficiency(bh, pos);
                              const fitMark = pos === 'DH' ? '' : prof >= 60 ? `·숙${prof}` : `·숙${prof}⚠`;
                              return (
                                <option key={bh.id} value={bh.id}>
                                  {bh.name}({getEffectiveHitterPrimaryPosition(bh)}{fitMark}·{bh.ability}·피로{Math.round(bh.fatigue)}%)
                                </option>
                              );
                            })}
                          </select>
                        )}
                        <select
                          value={getLineupPinMode(career, p.id)}
                          onChange={(e) => handleSetLineupPin(p.id, e.target.value as LineupPinMode)}
                          aria-label={`${p.name} 타순 고정`}
                          title="자동 배치에서 이 선수의 순번·위치를 고정"
                          className={`px-1 py-0.5 rounded border bg-white dark:bg-slate-950 text-[11px] w-[58px] ${
                            getLineupPinMode(career, p.id) === 'none'
                              ? 'border-slate-200 dark:border-slate-700'
                              : 'border-indigo-500 text-indigo-700 dark:text-indigo-300 font-bold'
                          }`}
                        >
                          <option value="none">고정▾</option>
                          <option value="both">둘다 고정 ({idx + 1}번·{pos})</option>
                          <option value="order">순번 고정 ({idx + 1}번)</option>
                          <option value="position">위치 고정 ({pos})</option>
                        </select>
                        <select
                          value={idx}
                          onChange={(e) => handleReorderList('lineup', idx, Number(e.target.value))}
                          aria-label={`${p.name} 타순 순번 직접 선택`}
                          title="타순 순번 직접 선택 (나머지 선수 자동 정렬)"
                          className="px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono-stats font-semibold"
                        >
                          {lineupPlayers.map((_, slotIdx) => (
                            <option key={slotIdx} value={slotIdx}>
                              {slotIdx + 1}번
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleReorderList('lineup', idx, idx - 1)}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="타순 위로"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === lineupPlayers.length - 1}
                          onClick={() => handleReorderList('lineup', idx, idx + 1)}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="타순 아래로"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 1군 벤치 야수 */}
              {benchHitters.length > 0 && (
                <div className="pt-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      1군 벤치 야수 ({benchHitters.length}명)
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      클릭 시 상세 · 우측 [선발 투입▾] 또는 상단 [교체▾]로 즉시 교체
                    </span>
                  </div>
                  <div className="@container divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded">
                    {benchHitters.map((bh) => {
                      const bs = getPlayerSeasonBatterStats(bh) ?? emptyBatterStats(false);
                      const onNt = isPlayerOnNationalTeamDuty(bh, career.gamesPlayed);
                      const posLabel = formatCompactPlayerPosition(bh);
                      const hasSecondaryPos = posLabel !== bh.position;
                      return (
                        <div
                          key={bh.id}
                          data-testid="bench-row"
                          className={`px-3 py-2 flex flex-col gap-1 @min-[480px]:flex-row @min-[480px]:items-center @min-[480px]:justify-between @min-[480px]:gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                            onNt ? 'bg-blue-500/5' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openPlayerCard(bh.id)}
                            className="min-w-0 @min-[480px]:flex-1 flex items-center gap-2 text-left"
                          >
                            <PlayerPortrait
                              player={bh}
                              season={career.season}
                              size="xs"
                              showTeamBadge={false}
                              showSourceTag={false}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex overflow-hidden whitespace-nowrap items-center gap-1.5">
                                <span className="px-1.5 py-px rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0">
                                  {getEffectiveHitterPrimaryPosition(bh)}
                                </span>
                                {bh.uniformNumber !== undefined && (
                                  <span className="font-mono-stats text-[11px] text-slate-400 shrink-0">
                                    #{bh.uniformNumber}
                                  </span>
                                )}
                                <span className="font-semibold shrink-0">{bh.name}</span>
                                <PlayerHandednessBadge player={bh} />
                                <FranchiseStarIcon active={isFranchiseStarPlayer(career, bh)} />
                                <PlayerForeignFlag player={bh} />
                                <PlayerCompactTag career={career} player={bh} />
                              </div>
                              <div className="mt-0.5 flex overflow-hidden whitespace-nowrap items-center gap-x-2 text-[11px] text-slate-500 font-mono-stats">
                                {hasSecondaryPos && (
                                  <span className="font-sans text-slate-500 dark:text-slate-400">
                                    {posLabel}
                                  </span>
                                )}
                                {(bs.AB ?? 0) > 0 ? (
                                  <span>
                                    타율 {formatRate3(calcAVG(bs.H, bs.AB))} · {bs.HR ?? 0}홈런 · OPS {formatRate3(calcOPS(bs))}
                                  </span>
                                ) : (
                                  <span className="font-sans text-slate-400">
                                    {(bs.G ?? 0) > 0 ? `${bs.G}경기 출장` : '출전 대기'}
                                  </span>
                                )}
                                <span
                                  data-testid="bench-fatigue-badge"
                                  title={`누적 피로도 ${Math.round(bh.fatigue)}%`}
                                  className={`shrink-0 px-1.5 py-px rounded font-mono-stats text-[10px] font-semibold ${
                                    bh.fatigue >= 65
                                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                      : bh.fatigue >= 40
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  피로 {Math.round(bh.fatigue)}%
                                </span>
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0 self-end @min-[480px]:self-auto">
                            <span
                              className={`font-mono-stats text-xs ${
                                bh.form >= 2
                                  ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                  : bh.form <= -2
                                    ? 'text-rose-600 dark:text-rose-400 font-bold'
                                    : 'text-slate-500'
                              }`}
                            >
                              {bh.ability} ({bh.form >= 0 ? `+${bh.form}` : bh.form})
                            </span>
                            {lineupPlayers.length > 0 && (
                              <select
                                value=""
                                onChange={(e) => {
                                  const rawVal = e.target.value;
                                  if (!rawVal) return;
                                  const slotIdx = Number(rawVal);
                                  const currentStarter = lineupPlayers[slotIdx];
                                  if (!currentStarter) return;
                                  const slotPos =
                                    teamState.lineupPositions?.[currentStarter.id] ?? currentStarter.position;
                                  try {
                                    setNotice(null);
                                    const repEff = computeEffectiveFieldingAtPosition(bh, slotPos);
                                    onUpdateCareer(setLineupSlot(career, slotIdx, bh.id, slotPos));
                                    setNotice(
                                      slotPos !== 'DH' && repEff.proficiency < 60
                                        ? `${slotIdx + 1}번 타순(${slotPos}): ${currentStarter.name} ↔ ${bh.name} 교체 완료 (숙련도 ${repEff.proficiency} · 미숙 페널티 -${Math.round(repEff.penalty)})`
                                        : `${slotIdx + 1}번 타순(${slotPos}): ${currentStarter.name} ↔ ${bh.name} 선수를 교체했습니다.`
                                    );
                                  } catch (err) {
                                    setNotice(err instanceof Error ? err.message : '선발 투입 불가');
                                  }
                                }}
                                aria-label={`${bh.name} 선발 타순 투입`}
                                title="선택한 선발 타순 자리에 즉시 투입"
                                className="px-1.5 py-0.5 rounded border team-accent-border bg-white dark:bg-slate-950 text-[11px] max-w-[118px]"
                              >
                                <option value="">선발 투입▾</option>
                                {lineupPlayers.map((starter, sIdx) => {
                                  const slotPos =
                                    teamState.lineupPositions?.[starter.id] ?? starter.position;
                                  const prof = slotPos === 'DH' ? 90 : getPositionProficiency(bh, slotPos);
                                  const fitMark =
                                    slotPos === 'DH' ? '' : prof >= 60 ? `·숙${prof}` : `·숙${prof}⚠`;
                                  return (
                                    <option key={starter.id} value={sIdx}>
                                      {sIdx + 1}번 {starter.name}({slotPos}
                                      {fitMark}·피로{Math.round(starter.fatigue)}%)
                                    </option>
                                  );
                                })}
                              </select>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Pitching Rotation + Bullpen (with Rotation Reordering & Starter/Bullpen Direct Swap) */}
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold">선발 로테이션 ({rotationPitchers.length}인 · 기본 4일 휴식)</h3>
                    <button
                      type="button"
                      onClick={() => {
                        const nextLocked = !teamState.rotationLockedByUser;
                        onUpdateCareer(setUserRotationLock(career, nextLocked));
                        setNotice(
                          nextLocked
                            ? '선발 로테이션을 단장 편성으로 고정했습니다. 감독 추천 일괄 적용 시 선발 순번을 덮어쓰지 않습니다.'
                            : '선발 로테이션 고정을 해제했습니다. 감독 추천 일괄 적용 시 추천 선발진도 함께 반영됩니다.'
                        );
                      }}
                      title={
                        teamState.rotationLockedByUser
                          ? '단장 편성 고정 중 — 클릭하면 해제'
                          : '클릭하면 단장 편성 로테이션을 고정(감독 추천 일괄 적용 시 유지)'
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer transition-colors ${
                        teamState.rotationLockedByUser
                          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {teamState.rotationLockedByUser ? (
                        <>
                          <Lock className="w-2.5 h-2.5" />
                          <span>단장 편성 고정</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-2.5 h-2.5" />
                          <span>로테이션 고정</span>
                        </>
                      )}
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-500">드래그 · 순번 선택 · 다음 등판 지정 · 불펜 1:1 교체</span>
                </div>
                <div className="@container divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded">
                  {rotationPitchers.map((p, i) => {
                    const isNext = i === teamState.nextStarterIdx % Math.max(1, rotationPitchers.length);
                    const onNt = isPlayerOnNationalTeamDuty(p, career.gamesPlayed);
                    const ps = getPlayerSeasonPitcherStats(p) ?? emptyPitcherStats(false);
                    const restDays = getPitcherRestDays(p, currentDateIso, career.gamesPlayed);
                    const consecDays = p.consecutivePitchDays ?? 0;
                    const lastDateLabel = p.lastPitchedDate
                      ? `${p.lastPitchedDate.slice(5)} (${restDays}일 휴식)`
                      : '등판 대기';
                    const isDraggingRot = dragItem?.kind === 'rotation' && dragItem.fromIdx === i;
                    const isDragOverRot =
                      dragOverSlot?.kind === 'rotation' &&
                      dragOverSlot.index === i &&
                      dragItem?.kind === 'rotation' &&
                      dragItem.fromIdx !== i;
                    return (
                      <div
                        key={p.id}
                        draggable
                        onDragStart={(e) => {
                          setDragItem({ kind: 'rotation', fromIdx: i });
                          e.dataTransfer.effectAllowed = 'move';
                          try {
                            e.dataTransfer.setData('text/plain', `rotation:${i}`);
                          } catch {
                            // ignore
                          }
                        }}
                        onDragOver={(e) => {
                          if (dragItem?.kind !== 'rotation') return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverSlot?.kind !== 'rotation' || dragOverSlot.index !== i) {
                            setDragOverSlot({ kind: 'rotation', index: i });
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverSlot?.kind === 'rotation' && dragOverSlot.index === i) {
                            setDragOverSlot(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragItem?.kind === 'rotation') {
                            handleReorderList('rotation', dragItem.fromIdx, i);
                          }
                          setDragItem(null);
                          setDragOverSlot(null);
                        }}
                        onDragEnd={() => {
                          setDragItem(null);
                          setDragOverSlot(null);
                        }}
                        data-testid="pitcher-row"
                        className={`w-full px-3 py-2 flex flex-col gap-1 @min-[760px]:flex-row @min-[760px]:items-center @min-[760px]:justify-between @min-[760px]:gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${pickedId === p.id ? 'ui-selected' : ''} ${
                          isDraggingRot ? 'opacity-50' : ''
                        } ${
                          isDragOverRot
                            ? 'ring-2 ring-inset ring-orange-500/80 bg-orange-500/10'
                            : onNt
                              ? 'bg-blue-500/5'
                              : ''
                        }`}
                      >
                        <div className="min-w-0 @min-[760px]:flex-1 flex items-start gap-1.5">
                          <span
                            className="mt-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0"
                            title="드래그하여 선발 로테이션 순번 이동"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => openPlayerCard(p.id)}
                            className="max-w-full overflow-hidden font-semibold flex items-center gap-1 @min-[480px]:gap-1.5 min-w-0 text-left whitespace-nowrap"
                          >
                            <span className="font-mono-stats team-accent-text shrink-0">
                              {i + 1}선발
                            </span>
                            <PlayerPortrait player={p} season={career.season} size="xs" showTeamBadge={false} showSourceTag={false} />
                            {p.uniformNumber !== undefined && (
                              <span className="font-mono-stats text-[11px] text-slate-400 shrink-0">
                                #{p.uniformNumber}
                              </span>
                            )}
                            <span className="shrink-0">{p.name}</span>
                            <PlayerHandednessBadge player={p} />
                            <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                            <PlayerForeignFlag player={p} />
                            <PlayerCompactTag career={career} player={p} />
                            {isNext && !onNt && (
                              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0">
                                · 다음 등판
                              </span>
                            )}
                            {!p.gameDayActive && !isNext && (
                              <span
                                className="text-[10px] text-slate-400 shrink-0"
                                title="당일 미출장(휴식 선발) — 등판 차례가 되면 자동으로 당일 출장 명단에 복귀합니다"
                              >
                                · 미출장(휴식)
                              </span>
                            )}
                          </button>
                          <div className="mt-0.5 flex flex-col @min-[480px]:flex-row @min-[480px]:items-center overflow-hidden whitespace-nowrap gap-x-2 gap-y-0.5 text-[10px] font-mono-stats text-slate-500 dark:text-slate-400">
                            <span className="shrink-0 font-semibold text-slate-700 dark:text-slate-200" data-testid="pitcher-season-stats">
                              {(ps.outs ?? 0) > 0
                                ? `ERA ${formatRate2(calcERA(ps.ER, ps.outs))} · ${ps.W ?? 0}승 ${ps.L ?? 0}패 · ${ps.SO ?? 0}K`
                                : '시즌 기록 없음'}
                            </span>
                            <div className="flex items-center gap-x-2 min-w-0">
                            <span>등판 {ps.G ?? 0}G</span>
                            <span>이닝 {formatIP(ps.outs)}</span>
                            {(ps.QS ?? 0) > 0 && (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                QS {ps.QS}{(ps.QSP ?? 0) > 0 ? `(QS+ ${ps.QSP})` : ''}
                              </span>
                            )}
                            <span
                              className={
                                p.fatigue >= 70
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : p.fatigue >= 45
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : ''
                              }
                            >
                              피로 {p.fatigue}%
                            </span>
                            {consecDays >= 2 && (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">
                                연투 {consecDays}일
                              </span>
                            )}
                            <span className="truncate" title={`최근 등판 ${lastDateLabel}`}>최근 {lastDateLabel}</span>
                            </div>
                          </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0 self-end @min-[760px]:self-auto">
                          <span className="font-mono-stats text-slate-500 mr-0.5">
                            {p.ability}({p.form >= 0 ? `+${p.form}` : p.form})
                          </span>
                          {!isNext && !onNt && !p.injury && (
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  setNotice(null);
                                  onUpdateCareer(setNextStartingPitcher(career, i));
                                  setNotice(
                                    restDays < 4 && career.gamesPlayed > 0
                                      ? `${i + 1}선발 ${p.name} 투수를 다음 경기 등판 차례로 지정했습니다. (현재 ${restDays}일 휴식 — 경기일 기준 4일 휴식 미달 시 다음 휴식 선발이 우선 등판할 수 있습니다)`
                                      : `${i + 1}선발 ${p.name} 투수를 다음 경기 선발 등판으로 지정했습니다.`
                                  );
                                } catch (err) {
                                  setNotice(err instanceof Error ? err.message : '다음 등판 지정 실패');
                                }
                              }}
                              title="이 투수를 다음 경기 선발 등판 차례로 지정"
                              className="px-1.5 py-0.5 rounded border border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold cursor-pointer"
                            >
                              다음 등판
                            </button>
                          )}
                          {myCatchers.length > 0 && (
                            <select
                              data-testid="personal-catcher-select"
                              value={p.personalCatcherId && career.players[p.personalCatcherId] ? p.personalCatcherId : ''}
                              onChange={(e) => {
                                const cid = e.target.value || null;
                                try {
                                  onUpdateCareer(setPersonalCatcher(career, p.id, cid));
                                  setNotice(
                                    cid
                                      ? `${p.name} 전담포수: ${career.players[cid]?.name ?? ''} (선발 등판 경기에 1군·출전 가능하면 선발 포수로 출전)`
                                      : `${p.name} 전담포수 지정을 해제했습니다.`
                                  );
                                } catch (err) {
                                  setNotice(err instanceof Error ? err.message : '전담포수 지정 실패');
                                }
                              }}
                              title="전담포수: 이 투수가 선발 등판하는 경기에 선발 포수로 출전"
                              className={`px-1 py-0.5 rounded border bg-white dark:bg-slate-950 text-[11px] max-w-[104px] ${
                                p.personalCatcherId ? 'border-sky-500/70 text-sky-700 dark:text-sky-300 font-semibold' : 'team-accent-border'
                              }`}
                            >
                              <option value="">전담포수 ▾</option>
                              {myCatchers.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}{c.rosterTier !== '1군' ? ` (${c.rosterTier})` : ''}
                                </option>
                              ))}
                            </select>
                          )}
                          {bullpenPitchers.length > 0 && (
                            <select
                              value=""
                              onChange={(e) => {
                                const bpId = e.target.value;
                                if (!bpId) return;
                                try {
                                  const bp = career.players[bpId];
                                  onUpdateCareer(swapRotationWithBullpen(career, i, bpId));
                                  if (bp) {
                                    setNotice(`${i + 1}선발: ${p.name} ↔ 불펜 ${bp.name} 투수를 교체했습니다.`);
                                  }
                                } catch (err) {
                                  setNotice(err instanceof Error ? err.message : '투수 교체 실패');
                                }
                              }}
                              title="1군 불펜 투수와 1:1 교체"
                              className="px-1 py-0.5 rounded border team-accent-border bg-white dark:bg-slate-950 text-[11px] max-w-[92px]"
                            >
                              <option value="">교체▾</option>
                              {bullpenPitchers.map((bp) => (
                                <option key={bp.id} value={bp.id}>
                                  {bp.name}({bp.ability}·{bp.form >= 0 ? `+${bp.form}` : bp.form}·피로{Math.round(bp.fatigue)}%)
                                </option>
                              ))}
                            </select>
                          )}
                          <select
                            value={i}
                            onChange={(e) => handleReorderList('rotation', i, Number(e.target.value))}
                            aria-label={`${p.name} 선발 순번 직접 선택`}
                            title="선발 순번 직접 선택 (나머지 투수 자동 정렬 · 다음 등판 차례 유지)"
                            className="px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono-stats font-semibold"
                          >
                            {rotationPitchers.map((_, rotIdx) => (
                              <option key={rotIdx} value={rotIdx}>
                                {rotIdx + 1}선발
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={i === 0}
                            onClick={() => handleReorderList('rotation', i, i - 1)}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="선발 순번 위로"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={i === rotationPitchers.length - 1}
                            onClick={() => handleReorderList('rotation', i, i + 1)}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="선발 순번 아래로"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                onUpdateCareer(togglePitcherRotationSpot(career, p.id));
                                setNotice(`${p.name} 투수를 불펜으로 전환했습니다.`);
                              } catch (err) {
                                setNotice(err instanceof Error ? err.message : '보직 전환 실패');
                              }
                            }}
                            className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="불펜으로 전환"
                          >
                            불펜↓
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
                  <h3 className="text-sm font-bold">1군 불펜 투수진 ({bullpenPitchers.length}명 · 6보직 운용)</h3>
                  <span className="text-[11px] text-slate-500">보직별 순위대로 등판 · 지치면 다음 순위 투수가 등판</span>
                </div>
                <div className="@container divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded" data-testid="bullpen-list">
                  {bullpenRoleGroups.flatMap((group) => [
                    <div
                      key={`role-${group.role}`}
                      data-testid="bullpen-role-header"
                      className="px-3 py-1 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-bold text-slate-600 dark:text-slate-300"
                    >
                      {group.role} ({group.members.length}명)
                    </div>,
                    ...group.members.map(({ player: p, bIdx }, roleIdx) => {
                    const ps = getPlayerSeasonPitcherStats(p) ?? emptyPitcherStats(false);
                    const normRole = normalizeBullpenRole(p.pitchRole);
                    const restDays = getPitcherRestDays(p, currentDateIso, career.gamesPlayed);
                    const consecDays = p.consecutivePitchDays ?? 0;
                    const lastDateLabel = p.lastPitchedDate
                      ? `${p.lastPitchedDate.slice(5)} (${restDays}일 휴식)`
                      : '등판 대기';
                    const isDraggingBp = dragItem?.kind === 'bullpen' && dragItem.fromIdx === bIdx;
                    const isDragOverBp =
                      dragOverSlot?.kind === 'bullpen' &&
                      dragOverSlot.index === bIdx &&
                      dragItem?.kind === 'bullpen' &&
                      dragItem.fromIdx !== bIdx;
                    return (
                      <div
                        key={p.id}
                        draggable
                        onDragStart={(e) => {
                          setDragItem({ kind: 'bullpen', fromIdx: bIdx });
                          e.dataTransfer.effectAllowed = 'move';
                          try {
                            e.dataTransfer.setData('text/plain', `bullpen:${bIdx}`);
                          } catch {
                            // ignore
                          }
                        }}
                        onDragOver={(e) => {
                          if (dragItem?.kind !== 'bullpen') return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverSlot?.kind !== 'bullpen' || dragOverSlot.index !== bIdx) {
                            setDragOverSlot({ kind: 'bullpen', index: bIdx });
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverSlot?.kind === 'bullpen' && dragOverSlot.index === bIdx) {
                            setDragOverSlot(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragItem?.kind === 'bullpen') {
                            handleBullpenDrop(dragItem.fromIdx, bIdx);
                          }
                          setDragItem(null);
                          setDragOverSlot(null);
                        }}
                        onDragEnd={() => {
                          setDragItem(null);
                          setDragOverSlot(null);
                        }}
                        data-testid="pitcher-row"
                        className={`w-full px-3 py-2 flex flex-col gap-1 @min-[760px]:flex-row @min-[760px]:items-center @min-[760px]:justify-between @min-[760px]:gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${pickedId === p.id ? 'ui-selected' : ''} ${
                          isDraggingBp ? 'opacity-50' : ''
                        } ${
                          isDragOverBp ? 'ring-2 ring-inset ring-orange-500/80 bg-orange-500/10' : ''
                        }`}
                      >
                        <div className="min-w-0 @min-[760px]:flex-1 flex items-start gap-1.5">
                          <span
                            className="mt-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-grab active:cursor-grabbing shrink-0"
                            title="드래그하여 불펜 등판 순번 이동"
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => openPlayerCard(p.id)}
                              className="max-w-full overflow-hidden font-medium flex items-center gap-1 @min-[480px]:gap-1.5 min-w-0 text-left whitespace-nowrap"
                            >
                              <span className="font-mono-stats text-[11px] team-accent-text shrink-0">
                                {roleIdx + 1}.
                              </span>
                              <PlayerPortrait player={p} season={career.season} size="xs" showTeamBadge={false} showSourceTag={false} />
                            {p.uniformNumber !== undefined && (
                              <span className="font-mono-stats text-[11px] text-slate-400 shrink-0">
                                #{p.uniformNumber}
                              </span>
                            )}
                            <span className="shrink-0 font-semibold">{p.name}</span>
                            <PlayerHandednessBadge player={p} />
                            <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                            <PlayerForeignFlag player={p} />
                            <PlayerCompactTag career={career} player={p} />
                            {!p.gameDayActive && (
                              <span className="text-[10px] text-slate-400 shrink-0">· 제외</span>
                            )}
                          </button>
                          <div className="mt-0.5 flex flex-col @min-[480px]:flex-row @min-[480px]:items-center overflow-hidden whitespace-nowrap gap-x-2 gap-y-0.5 text-[10px] font-mono-stats text-slate-500 dark:text-slate-400">
                            <span className="shrink-0 font-semibold text-slate-700 dark:text-slate-200" data-testid="pitcher-season-stats">
                              {(ps.outs ?? 0) > 0
                                ? `ERA ${formatRate2(calcERA(ps.ER, ps.outs))} · ${ps.W ?? 0}승 ${ps.L ?? 0}패 · ${ps.SO ?? 0}K`
                                : '시즌 기록 없음'}
                            </span>
                            <div className="flex items-center gap-x-2 min-w-0">
                            <span>등판 {ps.G ?? 0}G</span>
                            <span>이닝 {formatIP(ps.outs)}</span>
                            {((ps.SV ?? 0) > 0 || (ps.HLD ?? 0) > 0 || (ps.BS ?? 0) > 0) && (
                              <span>
                                {(ps.SV ?? 0) > 0 ? `${ps.SV}S ` : ''}
                                {(ps.HLD ?? 0) > 0 ? `${ps.HLD}H ` : ''}
                                {(ps.BS ?? 0) > 0 ? `${ps.BS}BS` : ''}
                              </span>
                            )}
                            <span
                              className={
                                consecDays >= 3
                                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                                  : consecDays === 2
                                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                  : ''
                              }
                            >
                              연투 {consecDays}일
                            </span>
                            <span
                              className={
                                p.fatigue >= 65
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : p.fatigue >= 40
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : ''
                              }
                            >
                              피로 {p.fatigue}%
                            </span>
                            <span className="truncate" title={`최근 등판 ${lastDateLabel}`}>최근 {lastDateLabel}</span>
                            </div>
                          </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1 shrink-0 self-end @min-[760px]:self-auto">
                          <span className="font-mono-stats text-slate-500 mr-0.5">
                            {p.ability}({p.form >= 0 ? `+${p.form}` : p.form})
                          </span>
                          <select
                            value={normRole}
                            onChange={(e) => {
                              try {
                                const nextRole = e.target.value as BullpenRoleType;
                                onUpdateCareer(setTeamBullpenPitcherRole(career, p.id, nextRole));
                                setNotice(`${p.name} 투수의 불펜 보직을 [${nextRole}]로 지정했습니다.`);
                              } catch (err) {
                                setNotice(err instanceof Error ? err.message : '불펜 보직 변경 실패');
                              }
                            }}
                            title="불펜 보직 변경 (마무리/셋업맨/필승조/중간계투/추격조/롱릴리프)"
                            className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[10px] font-semibold"
                          >
                            {ALL_BULLPEN_ROLES.map((roleOpt) => (
                              <option key={roleOpt} value={roleOpt}>
                                {roleOpt}
                              </option>
                            ))}
                          </select>
                          <select
                            value={bIdx}
                            onChange={(e) => handleReorderList('bullpen', bIdx, Number(e.target.value))}
                            aria-label={`${p.name} ${group.role} 내 순위 선택`}
                            title="같은 보직 안에서의 등판 순위"
                            className="px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[10px] font-mono-stats font-semibold"
                          >
                            {group.members.map((m, mIdx) => (
                              <option key={m.player.id} value={m.bIdx}>
                                {mIdx + 1}순위
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={roleIdx === 0}
                            onClick={() => handleReorderList('bullpen', bIdx, group.members[roleIdx - 1].bIdx)}
                            className="p-0.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="불펜 등판 순위 위로"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={roleIdx === group.members.length - 1}
                            onClick={() => handleReorderList('bullpen', bIdx, group.members[roleIdx + 1].bIdx)}
                            className="p-0.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="불펜 등판 순위 아래로"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                onUpdateCareer(togglePitcherRotationSpot(career, p.id));
                                setNotice(`${p.name} 투수를 선발 로테이션에 합류시켰습니다.`);
                              } catch (err) {
                                setNotice(err instanceof Error ? err.message : '선발 전환 실패');
                              }
                            }}
                            className="px-1.5 py-0.5 rounded team-accent-outline text-[10px] font-semibold"
                            title="선발 로테이션 합류"
                          >
                            선발↑
                          </button>
                        </div>
                      </div>
                    );
                    }),
                  ])}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Full Roster Management + 1군/2군 콜업·강등 */}
      {subTab === 'roster' && (
        <div className="space-y-3">
          {/* KBO Official Roster (68-man) & Developmental Rules Status Bar */}
          {(() => {
            const quota = getClubRosterQuotaSummary(career, teamId);
            const firstLimits = getKboFirstTeamRosterLimits(career);
            const targetFirstCap = firstLimits.targetStandardCap;
            const needsRebalance =
              quota.officialCount > quota.officialLimit ||
              quota.firstTeamCount !== targetFirstCap ||
              activeCount > firstLimits.maxGameDayActive;
            return (
              <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-stats">
                  <span className="font-bold text-slate-900 dark:text-white">
                    KBO 정식선수 정원{' '}
                    <strong className={quota.officialCount > quota.officialLimit ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}>
                      {quota.officialCount}/{quota.officialLimit}명
                    </strong>{' '}
                    <span className="text-slate-500 font-normal">
                      (1군 등록 {quota.firstTeamCount}/{targetFirstCap} · 당일 출장 {activeCount}/{firstLimits.maxGameDayActive} · 2군 {quota.secondTeamCount})
                    </span>
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-indigo-700 dark:text-indigo-300 font-semibold">
                    육성선수 {quota.developmentalCount}명 (단장 직접 영입 · 정식전환 · 자유방출 관리 · 1군 출전 불가)
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    고졸 육성 영입{' '}
                    <strong className={quota.hsDevSignedThisSeason >= quota.hsDevAnnualLimit ? 'text-rose-600' : ''}>
                      {quota.hsDevSignedThisSeason}/{quota.hsDevAnnualLimit}명
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {needsRebalance && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = autoRebalanceUserClubRoster(career);
                        onUpdateCareer(res.nextCareer, res.backupSnapshot);
                        setNotice(res.summary);
                      }}
                      className="px-2.5 py-1 rounded text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition-colors cursor-pointer"
                      title={`1군 등록 ${targetFirstCap}명 · 당일 출장 ${firstLimits.maxGameDayActive}명 · 정식 68명 · 2포수 체제를 1클릭으로 자동 정비합니다`}
                    >
                      1군 등록 {targetFirstCap}인 · 출장 {firstLimits.maxGameDayActive}인 자동 정비
                    </button>
                  )}
                  <span
                    className={`text-[11px] font-bold font-mono-stats ${
                      quota.isConversionWindowOpen
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {quota.isConversionWindowOpen
                      ? `단장 정식선수 전환 가능 (5/1 이후 · ${quota.currentDateIso})`
                      : `정식 전환 5월 1일 개시 예정 · 단장 직접 관리 (현재 ${quota.currentDateIso})`}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Roster Callup/Demotion Recommendations */}
          {recommendedMoves.length > 0 && (
            <div className="border team-accent-surface rounded-md p-3.5 space-y-2">
              <div className="text-xs font-bold flex items-center gap-1.5 team-accent-text">
                <Sparkles className="w-3.5 h-3.5" />
                <span>1군·2군 콜업 및 강등 추천</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {recommendedMoves.map((mv) => (
                  <div
                    key={`${mv.action}-${mv.player.id}`}
                    className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <PlayerPortrait player={mv.player} season={career.season} size="xs" showTeamBadge={false} showSourceTag={false} />
                      <div className="min-w-0">
                      <div className="font-bold flex items-center gap-1.5">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                            mv.action === '콜업'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-700 text-white'
                          }`}
                        >
                          {mv.action} 추천
                        </span>
                        <button
                          type="button"
                          onClick={() => openPlayerCard(mv.player.id)}
                          className="truncate hover:text-orange-600 dark:hover:text-orange-400 hover:underline text-left cursor-pointer"
                        >
                          {mv.player.name}
                        </button>
                        <FranchiseStarIcon active={isFranchiseStarPlayer(career, mv.player)} />
                        <PlayerForeignFlag player={mv.player} />
                        <span className="font-mono-stats text-slate-500">
                          {mv.player.ability}/{mv.player.potential}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {mv.reason}
                      </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        mv.action === '콜업'
                          ? handleCallUp(mv.player.id)
                          : handleDemote(mv.player.id)
                      }
                      className={`px-2.5 py-1 rounded text-[11px] font-bold shrink-0 ${
                        mv.action === '콜업'
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {mv.action === '콜업' ? '1군 콜업 ↑' : '2군 강등 ↓'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* #9: GM Direct Developmental Player Recruitment, Official Conversion & Release Panel */}
          {(() => {
            const unsignedMarket = (career.developmentalMarket ?? []).filter((c) => !c.signed);
            const coachRecMap = new Map(
              coachDevAdvice.recruitRecommendations.map((r) => [r.candidate.id, r.reason])
            );
            const coachConvMap = new Map(
              coachDevAdvice.conversionRecommendations.map((r) => [r.player.id, r.reason])
            );
            const sortedMarket = [...unsignedMarket].sort((a, b) => {
              const recA = coachRecMap.has(a.id) ? 1 : 0;
              const recB = coachRecMap.has(b.id) ? 1 : 0;
              if (recB !== recA) return recB - recA;
              if (fogOfWarScouting) {
                const aPot = getFoggedRatingBounds(`${career.careerId}:dev:${a.id}:pot`, a.potential, 5).midpoint;
                const aOvr = getFoggedRatingBounds(`${career.careerId}:dev:${a.id}:ovr`, a.ability, 4).midpoint;
                const bPot = getFoggedRatingBounds(`${career.careerId}:dev:${b.id}:pot`, b.potential, 5).midpoint;
                const bOvr = getFoggedRatingBounds(`${career.careerId}:dev:${b.id}:ovr`, b.ability, 4).midpoint;
                return bPot * 1.3 + bOvr - (aPot * 1.3 + aOvr) || a.name.localeCompare(b.name, 'ko');
              }
              return b.potential * 1.3 + b.ability - (a.potential * 1.3 + a.ability);
            });
            const myActiveDevPlayers = myPlayers
              .filter((p) => p.rosterTier === '육성' && !isMilitaryServing(p.militaryStatus))
              .sort((a, b) => b.ability * 1.4 + b.potential - (a.ability * 1.4 + a.potential));

            if (sortedMarket.length === 0 && myActiveDevPlayers.length === 0) return null;

            return (
              <div className="border border-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-950/15 rounded-md p-3.5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{career.season}시즌 단장 육성선수 관리: 영입 · 정식선수 전환 · 자유 방출</span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    단장 직접 결정 (코치 참고 의견: {coachDevAdvice.coachName})
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div className="font-bold text-indigo-700 dark:text-indigo-300">
                      신규 육성선수 영입 시장 ({sortedMarket.length}명)
                    </div>
                    {sortedMarket.length === 0 ? (
                      <div className="p-2.5 rounded border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
                        이번 시즌 육성선수 영입 시장의 후보를 모두 영입했습니다.
                      </div>
                    ) : (
                      sortedMarket.map((candidate) => {
                        const coachNote = coachRecMap.get(candidate.id);
                        return (
                          <div
                            key={candidate.id}
                            className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold flex items-center gap-1.5 flex-wrap">
                                <span>{candidate.name}</span>
                                <span className="text-slate-500 font-normal">
                                  ({candidate.position} · {candidate.age}세)
                                </span>
                                <span className="font-mono-stats text-indigo-600 dark:text-indigo-400">
                                  {fogOfWarScouting
                                    ? `${formatFoggedRatingRange(`${career.careerId}:dev:${candidate.id}:ovr`, candidate.ability, 4)}/${formatFoggedRatingRange(`${career.careerId}:dev:${candidate.id}:pot`, candidate.potential, 5)}`
                                    : `${candidate.ability}/${candidate.potential}`}
                                </span>
                                <span className="font-mono-stats text-[10px] text-orange-600 dark:text-orange-400">
                                  {formatKrwBillionKorean(candidate.signingCostBillion)}
                                </span>
                                {coachNote && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                    스카우트 추천
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {coachNote ?? `${candidate.originNote} · ${candidate.coachNote}`}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRecruitDevCandidate(candidate.id)}
                              className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                            >
                              육성 영입
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-emerald-700 dark:text-emerald-400">
                      보유 육성선수 직접 관리 ({myActiveDevPlayers.length}명)
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      단장이 직접 정식선수(2군 · 5월 1일 이후 · 정원 68명 이내) 전환 및 위약금 없는 자유 방출을 결정합니다.
                    </div>
                    {myActiveDevPlayers.length === 0 ? (
                      <div className="p-2.5 rounded border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
                        현재 보유 중인 육성선수가 없습니다.
                      </div>
                    ) : (
                      myActiveDevPlayers.map((player) => {
                        const audit = checkDevelopmentalConversionEligibility(career, player.id, teamId);
                        const convNote = coachConvMap.get(player.id);
                        const isConfirmingRelease = confirmReleaseDevId === player.id;
                        return (
                          <div
                            key={player.id}
                            className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => openPlayerCard(player.id)}
                                  className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline text-left cursor-pointer"
                                >
                                  {player.name}
                                </button>
                                <span className="text-slate-500 font-normal">
                                  ({player.position} · {player.age}세 · #{player.uniformNumber ?? '100+'})
                                </span>
                                <span className="font-mono-stats text-emerald-700 dark:text-emerald-400">
                                  {player.ability}/{player.potential}
                                </span>
                                {convNote && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                    전환 추천
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {convNote ?? (audit.eligible ? audit.draftAuditNote : audit.reasons[0])}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={!audit.eligible}
                                onClick={() => handleConvertDevPlayer(player.id)}
                                title={
                                  audit.eligible
                                    ? `정식선수(2군)로 전환 등록합니다. (${audit.draftAuditNote})`
                                    : audit.reasons.join(' / ')
                                }
                                className={`px-2 py-1 rounded font-bold text-[11px] whitespace-nowrap transition-colors ${
                                  audit.eligible
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                }`}
                              >
                                정식 전환
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReleaseDevPlayer(player.id)}
                                onBlur={() => {
                                  if (isConfirmingRelease) setConfirmReleaseDevId(null);
                                }}
                                title="육성선수 규정상 위약금 없이 자유 방출합니다"
                                className={`px-2 py-1 rounded font-bold text-[11px] whitespace-nowrap border transition-colors cursor-pointer ${
                                  isConfirmingRelease
                                    ? 'bg-rose-600 border-rose-600 text-white'
                                    : 'border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                }`}
                              >
                                {isConfirmingRelease ? '방출 확인?' : '방출'}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* FA 자격 취득 이탈 선수 안내 */}
          {departedFaPlayers.length > 0 && (
            <div className="border border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20 rounded-md px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="text-amber-900 dark:text-amber-200">
                <strong>FA 자동 이탈 선수 ({departedFaPlayers.length}명):</strong>{' '}
                {departedFaPlayers.map((p) => `${p.name}(${p.position})`).join(', ')} 선수는 FA 자격 취득으로 선수단에서 자동 이탈했습니다.
              </div>
              <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                [계약 · FA · 트레이드 → FA] 탭에서 원소속 재계약 가능
              </span>
            </div>
          )}

          {/* 선수단 방출 추천 패널 */}
          {releaseRecommendations.length > 0 && (
            <div className="border border-rose-500/40 bg-rose-50/40 dark:bg-rose-950/15 rounded-md p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-extrabold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                    <UserMinus className="w-3.5 h-3.5" />
                    <span>선수단 방출 추천 선수 ({releaseRecommendations.length}명)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    노쇠화·기량 저하·고연봉 대비 저효율·성장 정체 기준으로 프런트가 선별한 방출 검토 대상입니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReleaseAllRecommended}
                  className="px-3 py-1.5 rounded border border-rose-500/60 text-rose-700 dark:text-rose-300 hover:bg-rose-600 hover:text-white font-bold whitespace-nowrap"
                >
                  추천 선수 일괄 방출
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {releaseRecommendations.map((rec) => (
                  <div
                    key={rec.player.id}
                    className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openPlayerCard(rec.player.id)}
                          className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline truncate"
                        >
                          {rec.player.name}
                        </button>
                        <span className="text-slate-500 font-normal">
                          ({rec.player.rosterTier} · {rec.player.position} · {rec.player.age}세)
                        </span>
                        <span className="font-mono-stats text-rose-600 dark:text-rose-400">
                          {rec.player.ability}/{rec.player.potential}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {rec.reason} · {rec.salaryReliefText}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleReleaseRecommendedPlayer(rec.player.id)}
                      className="px-2.5 py-1 rounded border border-rose-500/50 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white font-bold text-[11px] shrink-0 whitespace-nowrap"
                    >
                      방출 처리
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 선수단 정리 예정 표시 (#12) 일괄 처리 바 */}
          {(() => {
            const markedPlayers = myPlayers.filter((p) => p.markedForOffseasonRelease);
            if (markedPlayers.length === 0) return null;
            return (
              <div className="border border-amber-500/45 bg-amber-50/50 dark:bg-amber-950/20 rounded-md p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-extrabold text-amber-800 dark:text-amber-300">
                    시즌 종료 후 정리 예정 지정 선수 ({markedPlayers.length}명)
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    {markedPlayers.map((mp) => `${mp.name}(${mp.position}·${mp.rosterTier})`).join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      setNotice(null);
                      const res = executeMarkedOffseasonReleases(career);
                      if (res.releasedNames.length > 0) {
                        onUpdateCareer(res.nextCareer, career);
                        setNotice(
                          `정리 예정 지정 선수 ${res.releasedNames.length}명을 일괄 방출했습니다 (${res.releasedNames.join(', ')}).`
                        );
                      } else {
                        setNotice(res.error ?? '방출할 정리 예정 선수가 없습니다.');
                      }
                    } catch (err) {
                      setNotice(err instanceof Error ? err.message : '정리 예정 일괄 방출 오류');
                    }
                  }}
                  className="px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold whitespace-nowrap"
                >
                  정리 예정 선수 일괄 방출 ({markedPlayers.length}명)
                </button>
              </div>
            );
          })()}

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', '1군', '2군', '육성', '대기'] as const).map((tf) => {
                  const count =
                    tf === 'ALL'
                      ? myPlayers.length
                      : myPlayers.filter((p) => p.rosterTier === tf).length;
                  return (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setTierFilter(tf)}
                      className={`px-3 py-1 text-xs font-semibold rounded border ${
                        tierFilter === tf
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {tf === 'ALL' ? `전체 (${count})` : `${tf} (${count})`}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplyBatchTraining}
                  className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    추천 훈련 일괄 적용
                    {trainingPendingCount > 0 ? ` (${trainingPendingCount}명)` : ' (최적화됨)'}
                  </span>
                </button>
                <span className="text-[11px] text-slate-500 font-mono-stats">
                  1군 최대 {getKboFirstTeamRosterLimits(career).maxRegistered}명 · 육성선수는 정식 전환 후 콜업
                </span>
              </div>
            </div>

            {/* 야수 / 투수 및 세부 포지션별 필터 바 */}
            <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="text-[10px] font-bold text-slate-400 mr-1">역할</span>
                {(
                  [
                    ['ALL', `전체 (${tierPlayers.length})`],
                    ['타자', `야수 (${tierPlayers.filter((p) => matchesRosterRole(p, '타자')).length})`],
                    ['투수', `투수 (${tierPlayers.filter((p) => matchesRosterRole(p, '투수')).length})`],
                  ] as const
                ).map(([rk, label]) => (
                  <button
                    key={rk}
                    type="button"
                    onClick={() => {
                      setRoleFilter(rk);
                      if (
                        rk === '타자' &&
                        (positionFilter === 'SP' || positionFilter === 'RP' || positionFilter === 'CL')
                      ) {
                        setPositionFilter('ALL');
                      } else if (
                        rk === '투수' &&
                        positionFilter !== 'ALL' &&
                        positionFilter !== 'SP' &&
                        positionFilter !== 'RP' &&
                        positionFilter !== 'CL'
                      ) {
                        setPositionFilter('ALL');
                      }
                    }}
                    className={`px-2 py-0.5 rounded font-bold border transition-colors cursor-pointer ${
                      roleFilter === rk && positionFilter === 'ALL'
                        ? 'team-accent-btn border-transparent'
                        : roleFilter === rk
                        ? 'border-orange-400 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                {(roleFilter !== 'ALL' || positionFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoleFilter('ALL');
                      setPositionFilter('ALL');
                    }}
                    className="ml-1 px-2 py-0.5 rounded text-[10px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                  >
                    필터 초기화
                  </button>
                )}
                <span className="ml-auto text-[11px] font-mono-stats text-slate-500">
                  표시 <strong className="text-slate-800 dark:text-slate-200">{filteredRoster.length}</strong>명 · 헤더 클릭으로 오름/내림차순 정렬
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                <span className="text-[10px] font-bold text-slate-400 mr-1">포지션</span>
                {(['SP', 'RP', 'CL'] as const).map((pos) => {
                  const cnt = tierPlayers.filter((p) => matchesRosterPositionFilter(p, pos)).length;
                  const active = positionFilter === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setPositionFilter('ALL');
                        } else {
                          setRoleFilter('투수');
                          setPositionFilter(pos);
                        }
                      }}
                      className={`px-2 py-0.5 rounded font-mono-stats font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : cnt === 0
                          ? 'border-slate-200/70 dark:border-slate-800 text-slate-400 opacity-60'
                          : 'border-sky-200 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/20 text-sky-700 dark:text-sky-300 hover:border-sky-400'
                      }`}
                    >
                      {pos} {cnt}
                    </button>
                  );
                })}
                <span className="mx-0.5 text-slate-300 dark:text-slate-700">|</span>
                {(['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'] as const).map((pos) => {
                  const cnt = tierPlayers.filter((p) => matchesRosterPositionFilter(p, pos)).length;
                  const active = positionFilter === pos;
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setPositionFilter('ALL');
                        } else {
                          setRoleFilter('타자');
                          setPositionFilter(pos);
                        }
                      }}
                      className={`px-2 py-0.5 rounded font-mono-stats font-bold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : cnt === 0
                          ? 'border-slate-200/70 dark:border-slate-800 text-slate-400 opacity-60'
                          : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 hover:border-emerald-400'
                      }`}
                    >
                      {pos} {cnt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded max-h-[520px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 z-10 text-slate-500">
                  <tr className="whitespace-nowrap">
                    <th className="py-2 px-2 text-right w-14">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('uniformNumber')}
                        className="inline-flex items-center gap-0.5 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                      >
                        <span>등번호</span>
                        <span className="text-[10px]">
                          {sortKey === 'uniformNumber' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                      >
                        <span>선수</span>
                        <span className="text-[10px]">
                          {sortKey === 'name' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2 px-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('salary')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                      >
                        <span>구분 · 연봉</span>
                        <span className="text-[10px]">
                          {sortKey === 'salary' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2 px-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('position')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                      >
                        <span>포지션</span>
                        <span className="text-[10px]">
                          {sortKey === 'position' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('age')}
                        className="inline-flex items-center gap-0.5 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                      >
                        <span>나이</span>
                        <span className="text-[10px]">
                          {sortKey === 'age' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2 px-2 text-right">
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleSort('ability')}
                          className={`inline-flex items-center gap-0.5 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer ${
                            sortKey === 'ability' ? 'text-orange-600 dark:text-orange-400' : ''
                          }`}
                        >
                          <span>능력</span>
                          <span className="text-[10px]">
                            {sortKey === 'ability' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                          </span>
                        </button>
                        <span className="text-slate-300 dark:text-slate-600">/</span>
                        <button
                          type="button"
                          onClick={() => handleToggleSort('potential')}
                          className={`inline-flex items-center gap-0.5 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer ${
                            sortKey === 'potential' ? 'text-orange-600 dark:text-orange-400' : ''
                          }`}
                        >
                          <span>잠재</span>
                          <span className="text-[10px]">
                            {sortKey === 'potential' ? (sortDir === 'asc' ? '▲' : '▼') : ''}
                          </span>
                        </button>
                      </span>
                    </th>
                    <th className="py-2 px-2 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('form')}
                        className="inline-flex items-center gap-0.5 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                      >
                        <span>컨디션</span>
                        <span className="text-[10px]">
                          {sortKey === 'form' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2 px-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('perf')}
                        title="타자 OPS · 투수 ERA 기준 정렬 (1군 기록 우선, 없으면 2군)"
                        className="inline-flex items-center gap-0.5 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                      >
                        <span>시즌 성적 (1군 · 2군)</span>
                        <span className="text-[10px]">{sortKey === 'perf' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span>
                      </button>
                    </th>
                    <th className="py-2 px-2">훈련 (추천)</th>
                    <th className="py-2 px-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('rosterTier')}
                        className="inline-flex items-center gap-0.5 hover:text-slate-900 dark:hover:text-white font-bold cursor-pointer"
                      >
                        <span>소속</span>
                        <span className="text-[10px]">
                          {sortKey === 'rosterTier' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th className="py-2 px-3 text-right">엔트리 · 보호 · 전환</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRoster.map((p) => {
                    const recTrain = computeRecommendedTrainingFocus(p);
                    return (
                    <tr key={p.id} className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${pickedId === p.id ? 'ui-selected' : ''}`}>
                      <td className="py-1.5 px-2 text-right font-mono-stats font-bold text-slate-500">
                        {p.uniformNumber !== undefined ? `#${p.uniformNumber}` : '—'}
                      </td>
                      <td className="py-1.5 px-3 font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openPlayerCard(p.id)}
                          className="hover:text-orange-600 dark:hover:text-orange-400 text-left inline-flex items-center gap-2 whitespace-nowrap"
                        >
                          <PlayerPortrait player={p} season={career.season} size="xs" showTeamBadge={false} showSourceTag={false} />
                          <span>{p.name}</span>
                          <PlayerHandednessBadge player={p} />
                          {p.userTradeBlocked && (
                            <span
                              title="단장 지정 트레이드 불가 (타 구단 트레이드 제안 차단)"
                              className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40 text-[9px] font-extrabold"
                            >
                              <Lock className="w-2.5 h-2.5" />
                              트불
                            </span>
                          )}
                          {tradeBlockIdSet.has(p.id) && (
                            <span
                              title="트레이드 블록(매물 공개) 등록 중"
                              className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/40 text-[9px] font-extrabold"
                            >
                              <ArrowLeftRight className="w-2.5 h-2.5" />
                              블록
                            </span>
                          )}
                          <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                          <PlayerForeignFlag player={p} />
                          <PlayerCompactTag career={career} player={p} />
                        </button>
                      </td>
                      <td className="py-1.5 px-2 text-slate-500 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <NationalityBadge
                            nationality={getNationalityDisplay(p.nationality ?? '한국').label}
                            size="xs"
                          />
                          {p.category !== '국내' && p.kboAdaptation !== undefined
                            ? `(${p.kboAdaptation}%)`
                            : `· ${formatMilitaryStatusLabel(resolveDisplayMilitaryStatus(p), p.category)}`}
                          {p.previousLeagueClub && p.acquisitionInfo && (
                            <span className="text-[10px] text-slate-400 truncate max-w-[110px]" title={p.acquisitionInfo.label}>
                              · {p.acquisitionInfo.label}
                            </span>
                          )}
                        </div>
                        {p.previousLeagueClub && (
                          <div className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 truncate max-w-[165px]" title={p.previousLeagueClub}>
                            직전: {p.previousLeagueClub}
                          </div>
                        )}
                        {p.acquisitionInfo && !p.previousLeagueClub && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[150px]" title={p.acquisitionInfo.label}>
                            {p.acquisitionInfo.type === '육성선수' || p.rosterTier === '육성'
                              ? `육성선수 · ${p.acquisitionInfo.label}`
                              : p.acquisitionInfo.label}
                          </div>
                        )}
                        {p.contract.currency === 'KRW' ? (() => {
                          const yoy = computeYoYSalaryChange(
                            p.contract.annualSalary,
                            p.previousAnnualSalary
                          );
                          return (
                            <div className="flex items-center gap-1.5 text-[10px] font-mono-stats text-slate-500 mt-0.5 min-h-[19px]">
                              <span>
                                연봉 {p.contract.annualSalary.toFixed(1)}억{' '}
                                <span
                                  className={
                                    yoy.direction === 'up'
                                      ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                      : yoy.direction === 'down'
                                      ? 'text-rose-600 dark:text-rose-400 font-bold'
                                      : 'text-slate-400'
                                  }
                                >
                                  ({yoy.label})
                                </span>
                              </span>
                              <PlayerFaCountdownBadge career={career} player={p} />
                            </div>
                          );
                        })() : (
                          <div className="flex items-center gap-1.5 text-[10px] font-mono-stats text-slate-500 mt-0.5 min-h-[19px]">
                            <span>
                              연봉 ${Math.round(p.contract.annualSalary).toLocaleString()}
                              {p.contract.totalValue > p.contract.annualSalary
                                ? ` (총 $${Math.round(p.contract.totalValue).toLocaleString()})`
                                : ''}
                            </span>
                          </div>
                        )}
                      </td>
                      <td
                        className="py-1.5 px-2 whitespace-nowrap font-mono-stats"
                        title={
                          p.role === '타자'
                            ? ALL_HITTER_LINEUP_POSITIONS.map((fp) => `${fp}:${getPositionProficiency(p, fp)}`).join(' · ')
                            : p.position
                        }
                      >
                        {p.position === 'DH' ? (
                          <span className="inline-flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-extrabold text-[10px]">
                              DH
                            </span>
                            {formatCompactPlayerPosition(p).replace(/^DH\s*/, '') && (
                              <span className="text-slate-500 text-[10px]">
                                {formatCompactPlayerPosition(p).replace(/^DH\s*/, '')}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span>{formatCompactPlayerPosition(p)}</span>
                        )}
                        {canChangePitcherRole(career, p) && (
                          <select
                            aria-label={`${p.name} 보직`}
                            title="보직 변경"
                            value={getPitcherAssignedRole(career, p)}
                            onChange={(e) => handleChangePitcherRole(p.id, e.target.value as AssignablePitcherRole)}
                            className="ml-1 px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-sans"
                          >
                            {ASSIGNABLE_PITCHER_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        )}
                        {p.positionTrainingTarget && (
                          <span className="ml-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                            [훈련:{p.positionTrainingTarget}]
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-stats whitespace-nowrap">{p.age}세</td>
                      <td className="py-1.5 px-2 text-right font-mono-stats font-semibold whitespace-nowrap">
                        {p.ability}/{p.potential}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono-stats whitespace-nowrap">
                        {p.form >= 0 ? `+${p.form}` : p.form}
                      </td>
                      <td className="py-1.5 px-2">
                        <RosterSeasonStatsCell player={p} />
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          <select
                            value={p.trainingFocus ?? ''}
                            onChange={(e) =>
                              handleRosterAction(p.id, {
                                trainingFocus: (e.target.value || null) as TrainingFocus,
                              })
                            }
                            className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                          >
                            {getTrainingOptionsFor(p).map((opt) => (
                              <option
                                key={opt ?? 'none'}
                                value={opt ?? ''}
                                title={opt ? getTrainingFocusDescription(opt, p) : undefined}
                              >
                                {opt ?? '미배정'}
                              </option>
                            ))}
                          </select>
                          <span
                            title={recTrain.reason}
                            className={`text-[10px] font-semibold whitespace-nowrap ${
                              followsTrainingRecommendation(p.trainingFocus, recTrain.focus)
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {isPlayerAtPotentialCap(p) ? `유지:${recTrain.focus}` : `추천:${recTrain.focus}`}
                          </span>
                        </div>
                      </td>
                      <td className="py-1.5 px-2 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-semibold whitespace-nowrap ${
                            p.rosterTier === '1군'
                              ? 'text-orange-700 dark:text-orange-300'
                              : p.rosterTier === '육성'
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {p.rosterTier}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          {p.rosterTier === '1군' ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRosterAction(p.id, { gameDayActive: !p.gameDayActive })
                                }
                                title={
                                  p.gameDayActive
                                    ? '당일 출장 명단 포함 (클릭 시 미출장 전환)'
                                    : teamState.rotationOrder.includes(p.id) && !p.gameDayExcludedByUser && !p.injury
                                      ? '당일 미출장 (휴식 선발 · 등판일 자동 복귀 · 클릭 시 출장 전환)'
                                      : '당일 출장 제외 (클릭 시 출장 명단 포함)'
                                }
                                className={`px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap ${
                                  p.gameDayActive
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : teamState.rotationOrder.includes(p.id) && !p.gameDayExcludedByUser && !p.injury
                                      ? 'border-sky-300 dark:border-sky-700/80 text-sky-600 dark:text-sky-300 bg-sky-50/70 dark:bg-sky-950/30'
                                      : 'border-slate-300 dark:border-slate-700 text-slate-500'
                                }`}
                              >
                                {p.gameDayActive
                                  ? '출장'
                                  : teamState.rotationOrder.includes(p.id) && !p.gameDayExcludedByUser && !p.injury
                                    ? '휴식제외'
                                    : '제외'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDemote(p.id)}
                                className="px-2 py-0.5 rounded text-[11px] font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                              >
                                2군 강등↓
                              </button>
                            </>
                          ) : p.rosterTier === '육성' ? (
                            (() => {
                              const audit = checkDevelopmentalConversionEligibility(career, p.id, teamId);
                              const isConfirming = confirmReleaseDevId === p.id;
                              return (
                                <>
                                  <button
                                    type="button"
                                    disabled={!audit.eligible}
                                    onClick={() => handleConvertDevPlayer(p.id)}
                                    title={
                                      audit.eligible
                                        ? `정식선수(2군)로 전환합니다. (${audit.draftAuditNote})`
                                        : audit.reasons.join(' / ')
                                    }
                                    className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap ${
                                      audit.eligible
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                    }`}
                                  >
                                    정식전환
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReleaseDevPlayer(p.id)}
                                    onBlur={() => {
                                      if (isConfirming) setConfirmReleaseDevId(null);
                                    }}
                                    title="육성선수 위약금 없는 자유 방출"
                                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                                      isConfirming
                                        ? 'bg-rose-600 border-rose-600 text-white'
                                        : 'border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                    }`}
                                  >
                                    {isConfirming ? '방출확인?' : '방출'}
                                  </button>
                                </>
                              );
                            })()
                          ) : p.overseasTrainingLocation ? (
                            <button
                              type="button"
                              disabled
                              title={`${p.overseasTrainingLocation} 해외연수 중${p.overseasTrainingReturnRound ? ` (R${p.overseasTrainingReturnRound} 복귀 예정)` : ''} — 복귀 전까지 1군 콜업 불가`}
                              className="px-2 py-0.5 rounded text-[11px] font-semibold border border-sky-300 dark:border-sky-800 text-sky-600 dark:text-sky-400 cursor-not-allowed whitespace-nowrap"
                            >
                              해외연수중
                            </button>
                          ) : isMilitaryServing(p.militaryStatus) ? (
                            <button
                              type="button"
                              disabled
                              title={`${p.militaryReturnSeason ? `${p.militaryReturnSeason}시즌 ` : ''}상무 전역 후 복귀 전까지 1군 콜업 불가`}
                              className="px-2 py-0.5 rounded text-[11px] font-semibold border border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed whitespace-nowrap"
                            >
                              상무 복무중
                            </button>
                          ) : isPlayerBlockedFromFirstTeamByRehab(p) ? (
                            <button
                              type="button"
                              disabled
                              title={`재활 ${p.injury?.rehabStage ?? 1}단계(${p.injury?.rehabStageLabel ?? '치료 및 회복'}) 진행 중 — 재활 7단계(1군 복귀 가능) 도달 후 최종 승인 필요`}
                              className="px-2 py-0.5 rounded text-[11px] font-semibold border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 cursor-not-allowed whitespace-nowrap"
                            >
                              재활 {p.injury?.rehabStage ?? 1}/7단계
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleCallUp(p.id)}
                              className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
                            >
                              1군 콜업↑
                            </button>
                          )}
                          {p.category === '국내' && p.rosterTier !== '육성' && (() => {
                            const isOnBlock = tradeBlockIdSet.has(p.id);
                            const blockIneligible = isOnBlock ? null : getTradeBlockIneligibilityReason(career, p);
                            const isBlockFull = !isOnBlock && tradeBlockIds.length >= MAX_TRADE_BLOCK_PLAYERS;
                            const isDisabled = !isOnBlock && (Boolean(blockIneligible) || isBlockFull);
                            return (
                              <button
                                type="button"
                                disabled={isDisabled}
                                onClick={() => handleToggleTradeBlock(p.id)}
                                title={
                                  isOnBlock
                                    ? '트레이드 블록 등록 중 — 클릭하여 매물 해제'
                                    : blockIneligible
                                    ? blockIneligible
                                    : isBlockFull
                                    ? `트레이드 블록 정원(${MAX_TRADE_BLOCK_PLAYERS}명)이 가득 찼습니다.`
                                    : `트레이드 블록에 바로 등록 (현재 ${tradeBlockIds.length}/${MAX_TRADE_BLOCK_PLAYERS}명 · 타 구단 경쟁 오퍼 수신)`
                                }
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-flex items-center gap-0.5 whitespace-nowrap ${
                                  isOnBlock
                                    ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700 cursor-pointer'
                                    : isDisabled
                                    ? 'border-slate-200 dark:border-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer'
                                }`}
                              >
                                <ArrowLeftRight className="w-2.5 h-2.5" />
                                <span>{isOnBlock ? '블록✓' : '블록'}</span>
                              </button>
                            );
                          })()}
                          {p.category === '국내' && (
                            <button
                              type="button"
                              onClick={() => handleToggleTradeLock(p.id)}
                              title={
                                p.userTradeBlocked
                                  ? '트레이드 불가 설정 해제 (다시 트레이드 및 타 구단 제안 허용)'
                                  : '트레이드 불가 설정 (타 구단 트레이드 제안 및 트레이드 대상에서 완전 제외)'
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-flex items-center gap-0.5 cursor-pointer ${
                                p.userTradeBlocked
                                  ? 'bg-amber-600 border-amber-600 text-white'
                                  : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:border-amber-400 hover:text-amber-600 dark:hover:text-amber-400'
                              }`}
                            >
                              <Lock className="w-2.5 h-2.5" />
                              <span>{p.userTradeBlocked ? '트불✓' : '트불'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                const { nextCareer, marked } = togglePlayerOffseasonReleaseMark(career, p.id);
                                onUpdateCareer(nextCareer);
                                setNotice(
                                  marked
                                    ? `${p.name} 선수를 시즌 종료 후 정리 예정 명단에 지정했습니다.`
                                    : `${p.name} 선수의 정리 예정 지정을 해제했습니다.`
                                );
                              } catch (err) {
                                setNotice(err instanceof Error ? err.message : '정리 예정 표시 오류');
                              }
                            }}
                            title="시즌 종료 후 방출 예정 선수로 미리 표시"
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              p.markedForOffseasonRelease
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400'
                            }`}
                          >
                            {p.markedForOffseasonRelease ? '정리예정✓' : '정리표시'}
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Growth, Overseas Training & Training Report */}
      {subTab === 'growth' && (
        <div className="space-y-4">
          {/* 1:1 Pitching Lab & Hitting Lab Intensive Training */}
          {(() => {
            const labUsage = getSeasonLabUsage(career);
            const eligibleLabPlayers = myPlayers
              .filter(
                (p) =>
                  (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성') &&
                  !isMilitaryServing(p.militaryStatus) &&
                  !p.overseasTrainingLocation &&
                  !labUsage.trainedPlayerIdsThisSeason.has(p.id)
              )
              .sort((a, b) => b.potential - a.potential || b.ability - a.ability);
            const selectedLabPlayer =
              eligibleLabPlayers.find((p) => p.id === labPlayerId) ?? eligibleLabPlayers[0];
            const rolePrograms = selectedLabPlayer
              ? PLAYER_LAB_PROGRAMS.filter((pr) => pr.role === selectedLabPlayer.role)
              : [];
            const activeProgram =
              rolePrograms.find((pr) => pr.id === labProgramId) ?? rolePrograms[0];
            const learnablePitches = selectedLabPlayer
              ? getLearnablePitchesForPitcher(selectedLabPlayer)
              : [];
            const activePitchChoice = learnablePitches.includes(labPitchType)
              ? labPitchType
              : learnablePitches[0];

            return (
              <div className="border border-indigo-200 dark:border-indigo-900/60 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-extrabold">
                      <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span>1:1 집중 특훈 (구종 · 구속 · 제구 · 타격 · 주루 · 수비 · 체력)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      시즌당 핵심 육성 선수 최대 {MAX_PLAYER_LAB_SESSIONS_PER_SEASON}명에게 전담 특훈을 배정합니다. 투수는 구종·구속·제구·체력, 타자는 파워·선구안·컨택·주루·수비·체력 중에서 고를 수 있습니다.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-mono-stats font-bold px-2.5 py-0.5 rounded ${
                      labUsage.remainingCount > 0
                        ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {career.season} 시즌 잔여 {labUsage.remainingCount}/{MAX_PLAYER_LAB_SESSIONS_PER_SEASON}명
                  </span>
                </div>

                {selectedLabPlayer && activeProgram && (
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-bold text-slate-500">1. 대상 선수 선택</label>
                          <button
                            type="button"
                            onClick={() => selectedLabPlayer && openPlayerCard(selectedLabPlayer.id)}
                            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            선수 세부능력치 보기
                          </button>
                        </div>
                        <select
                          value={selectedLabPlayer.id}
                          onChange={(e) => {
                            const nextPl = eligibleLabPlayers.find((x) => x.id === e.target.value);
                            setLabPlayerId(e.target.value);
                            if (nextPl) {
                              const firstProg = PLAYER_LAB_PROGRAMS.find((pr) => pr.role === nextPl.role);
                              if (firstProg) setLabProgramId(firstProg.id);
                            }
                          }}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                        >
                          {eligibleLabPlayers.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              [{pl.rosterTier}] {pl.name} ({pl.position} · {pl.age}세 · {pl.ability}/{pl.potential})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-500">2. 전담 특훈 프로그램</label>
                        <select
                          value={activeProgram.id}
                          onChange={(e) => setLabProgramId(e.target.value as PlayerLabProgramId)}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                        >
                          {rolePrograms.map((pr) => (
                            <option key={pr.id} value={pr.id}>
                              {pr.label} ({pr.costBillion}억)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-500">
                          {activeProgram.requiresPitchChoice ? '3. 습득할 신규 변화구' : '3. 실행'}
                        </label>
                        <div className="flex items-center gap-2">
                          {activeProgram.requiresPitchChoice && (
                            <select
                              value={activePitchChoice ?? ''}
                              onChange={(e) => setLabPitchType(e.target.value as PitchTypeName)}
                              disabled={learnablePitches.length === 0}
                              className="flex-1 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                            >
                              {learnablePitches.length === 0 ? (
                                <option value="">장착 가능 구종 없음</option>
                              ) : (
                                learnablePitches.map((pt) => (
                                  <option key={pt} value={pt}>
                                    {pt}
                                  </option>
                                ))
                              )}
                            </select>
                          )}
                          <button
                            type="button"
                            disabled={
                              labUsage.remainingCount <= 0 ||
                              (activeProgram.requiresPitchChoice && !activePitchChoice)
                            }
                            onClick={() => {
                              try {
                                const { nextCareer, backupSnapshot, record } = runPlayerLabProgram(
                                  career,
                                  selectedLabPlayer.id,
                                  activeProgram.id,
                                  activePitchChoice
                                );
                                onUpdateCareer(nextCareer, backupSnapshot);
                                setNotice(`1:1 집중 랩 수료 — ${record.playerName}: ${record.resultSummary}`);
                              } catch (err) {
                                setNotice(err instanceof Error ? err.message : '집중 특훈 오류');
                              }
                            }}
                            className={`px-3 py-1.5 rounded text-xs font-extrabold shrink-0 transition ${
                              labUsage.remainingCount > 0 &&
                              (!activeProgram.requiresPitchChoice || Boolean(activePitchChoice))
                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer'
                                : 'border border-slate-300 dark:border-slate-700 text-slate-400 opacity-60 cursor-not-allowed'
                            }`}
                          >
                            특훈 실행 ({activeProgram.costBillion}억)
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] text-indigo-700 dark:text-indigo-300 font-medium">
                      효과: {activeProgram.summary}
                    </div>
                  </div>
                )}

                {labUsage.seasonRecords.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded text-xs">
                    {labUsage.seasonRecords.map((rec) => (
                      <div key={rec.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          <button
                            type="button"
                            onClick={() => openPlayerCard(rec.playerId)}
                            className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline cursor-pointer"
                          >
                            {rec.playerName}
                          </button>{' '}
                          ({rec.position}) · {rec.programLabel}
                        </span>
                        <span className="text-[11px] font-mono-stats text-emerald-700 dark:text-emerald-400">
                          {rec.resultSummary}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Overseas Training Program Panel (#7) */}
          {(() => {
            const overseasQuota = getOverseasTrainingQuotaStatus(career);
            return (
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Plane className="w-4 h-4 team-accent-text" />
                  <span>부진·유망주 해외연수 파견 (미국 · 일본 · 호주/대만)</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  구단당 시즌 최대 {MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON}명 · 선수당 시즌 {MAX_OVERSEAS_TRAINING_PER_PLAYER_SEASON}회 / 커리어 최대 {MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER}회까지 파견할 수 있습니다.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono-stats">
                <span
                  className={`px-2 py-0.5 rounded font-bold border ${
                    overseasQuota.clubRemainingThisSeason > 0
                      ? 'border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                      : 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {overseasQuota.seasonKey} 잔여 {overseasQuota.clubRemainingThisSeason}/{overseasQuota.clubLimitPerSeason}명
                </span>
                <span className="text-slate-500">
                  연수중 {activeOverseas.length}명 · 수료 {completedOverseas.length}명
                </span>
              </div>
            </div>

            {/* 3 Overseas Programs Legend */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              {OVERSEAS_TRAINING_PROGRAMS.map((prog) => (
                <div
                  key={prog.id}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1"
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{prog.name}</span>
                    <span className="font-mono-stats team-accent-text">
                      {prog.costBillion}억 · {prog.durationRounds}G
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{prog.effectSummary}</div>
                </div>
              ))}
            </div>

            {/* Active / Completed Overseas Training Status */}
            {(activeOverseas.length > 0 || completedOverseas.length > 0) && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded text-xs">
                {activeOverseas.map((rec) => (
                  <div key={rec.id} className="px-3 py-2 flex items-center justify-between gap-2 team-accent-row">
                    <span className="font-bold">
                      <button
                        type="button"
                        onClick={() => openPlayerCard(rec.playerId)}
                        className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline cursor-pointer"
                      >
                        {rec.playerName}
                      </button>{' '}
                      · {rec.location} 연수 중
                    </span>
                    <span className="font-mono-stats team-accent-text">
                      {rec.returnRound}경기 시점 2군 복귀 예정
                    </span>
                  </div>
                ))}
                {completedOverseas.slice(0, 4).map((rec) => (
                  <div key={rec.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      <button
                        type="button"
                        onClick={() => openPlayerCard(rec.playerId)}
                        className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline cursor-pointer"
                      >
                        {rec.playerName}
                      </button>{' '}
                      · {rec.location} 수료 완료
                    </span>
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono-stats">
                      {rec.resultSummary ?? '복귀 완료'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Recommended Candidates to Dispatch */}
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">추천 대상 선수</th>
                    <th className="py-2 px-2">소속/포지션</th>
                    <th className="py-2 px-2 text-right">나이</th>
                    <th className="py-2 px-2 text-right">능력/잠재</th>
                    <th className="py-2 px-2 text-right">컨디션</th>
                    <th className="py-2 px-3 text-right">해외연수 파견</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overseasCandidates.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3 font-bold whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openPlayerCard(p.id)}
                            className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline text-left"
                          >
                            {p.name}
                          </button>
                          <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                          <PlayerForeignFlag player={p} />
                          {p.form <= -2 ? (
                            <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              · 부진 교정
                            </span>
                          ) : p.age <= 24 ? (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              · 유망주 육성
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-slate-500">
                        {p.rosterTier} · {p.position}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-stats">{p.age}세</td>
                      <td className="py-2 px-2 text-right font-mono-stats font-semibold">
                        {p.ability}/{p.potential}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-stats">
                        <span className={p.form <= -1 ? 'text-rose-600 dark:text-rose-400 font-bold' : ''}>
                          {p.form >= 0 ? `+${p.form}` : p.form}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        {(() => {
                          const pSeasonUsed = overseasQuota.playerSeasonCounts[p.id] ?? 0;
                          const pCareerUsed = overseasQuota.playerCareerCounts[p.id] ?? 0;
                          const playerBlockedReason =
                            overseasQuota.clubRemainingThisSeason <= 0
                              ? `이번 시즌 구단 파견 한도(${MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON}명) 소진`
                              : pSeasonUsed >= MAX_OVERSEAS_TRAINING_PER_PLAYER_SEASON
                              ? '이번 시즌 연수 완료'
                              : pCareerUsed >= MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER
                              ? `통산 ${MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER}회 한도 도달`
                              : null;
                          if (playerBlockedReason) {
                            return (
                              <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                                {playerBlockedReason}
                              </span>
                            );
                          }
                          return (
                            <div className="inline-flex flex-wrap justify-end gap-1">
                              {OVERSEAS_TRAINING_PROGRAMS.map((prog) => {
                                const regionLabel =
                                  prog.id === 'US_DRIVELINE'
                                    ? '미국'
                                    : prog.id === 'JP_MIYAZAKI'
                                    ? '일본'
                                    : '호주';
                                const shortLabel = `${regionLabel}(${prog.costBillion}억)`;
                                const cantAfford =
                                  career.finances.cashBalanceBillion !== null &&
                                  career.finances.cashBalanceBillion < prog.costBillion;
                                return (
                                  <button
                                    key={prog.id}
                                    type="button"
                                    disabled={cantAfford}
                                    onClick={() => handleDispatchOverseasTraining(p.id, prog.id)}
                                    className="px-2 py-1 rounded team-accent-outline disabled:opacity-40 text-[11px] font-semibold"
                                  >
                                    {shortLabel}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
            );
          })()}

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold">
                <TrendingUp className="w-4 h-4 text-emerald-600" />
                <span>10경기 단위 선수 성장 · 훈련 · 시설 반영 리포트</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                잠재력 여유분, 1군/2군 출전 기회, 전담 코치 능력치, 훈련 아카데미 Lv.{career.finances.investments?.academyLevel ?? 1} 및 집중 훈련 설정이 종합 반영됩니다.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleApplyBatchTraining}
                className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  선수단 추천 훈련 일괄 적용
                  {trainingPendingCount > 0 ? ` (${trainingPendingCount}명)` : ''}
                </span>
              </button>
              <div className="flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setGrowthScope('team')}
                  className={`px-3 py-1 font-semibold ${
                    growthScope === 'team' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : ''
                  }`}
                >
                  우리 구단
                </button>
                <button
                  type="button"
                  onClick={() => setGrowthScope('league')}
                  className={`px-3 py-1 font-semibold ${
                    growthScope === 'league' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : ''
                  }`}
                >
                  리그 전체
                </button>
              </div>
            </div>
          </div>

          {(() => {
            const logs = [...career.growthLogs]
              .filter((g) => (growthScope === 'team' ? g.teamId === teamId : true))
              .reverse();
            if (logs.length === 0) {
              return (
                <div className="p-4 text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded">
                  아직 10경기 평가 주기에 도달한 성장 변동 기록이 없습니다. 매 10경기마다 자동 평가가 실행됩니다.
                </div>
              );
            }
            return (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded max-h-[460px] overflow-y-auto text-xs">
                {logs.map((gr) => {
                  const targetPlayer = career.players[gr.playerId];
                  const isRivalFogged =
                    fogOfWarScouting &&
                    gr.teamId !== teamId &&
                    Boolean(targetPlayer && getScoutedRatingDisplay(career, targetPlayer, true).isFogged);
                  return (
                  <div key={gr.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 font-bold">
                        <TeamLogo teamId={gr.teamId} size="xs" />
                        <button
                          type="button"
                          onClick={() => openPlayerCard(gr.playerId)}
                          className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline text-left cursor-pointer"
                        >
                          {gr.playerName}
                        </button>
                        <span
                          className={`font-mono-stats ${
                            gr.delta > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {isRivalFogged
                            ? gr.delta > 0
                              ? '성장 상승 (미정찰)'
                              : '기량 하락 (미정찰)'
                            : `${gr.prevAbility} → ${gr.nextAbility} (${gr.delta > 0 ? `+${gr.delta}` : gr.delta})`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        근거:{' '}
                        {isRivalFogged
                          ? '정규시즌 출전 추이 기반 평가 (정밀 스카우팅 후 상세 근거 확인)'
                          : gr.reason}
                      </div>
                    </div>
                    <div className="text-[11px] font-mono-stats text-slate-500 shrink-0 text-right">
                      <div>{gr.round}G 주기</div>
                      <div>{gr.sampleText}</div>
                    </div>
                  </div>
                  );
                })}
              </div>
            );
          })()}
          </div>
        </div>
      )}

      {/* TAB 5: 등번호 현황판 (영구결번 · 빈 번호 · 변경) */}
      {subTab === 'numbers' && <UniformNumberBoard career={career} onUpdateCareer={onUpdateCareer} />}

      {/* TAB 4: Injuries & Medical Rehab Clearance (#21) */}
      {subTab === 'injuries' && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldAlert className="w-4 h-4 text-red-500" />
              <span>구단 의료진 재활 현황 · 복귀 승인 센터</span>
            </div>
            <span className="text-[11px] text-slate-500">
              잔여일수가 끝나면 자동 완전 회복 · 2일 이상 남으면 집중 재활로 단축 (선수당 하루 1번) · 재활 60% 이상이면 조기 복귀 강행 가능 (재발·피로 위험)
            </span>
          </div>
          {injuredPlayers.length === 0 ? (
            <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
              현재 구단 내 부상·재활 중인 선수가 없습니다.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {injuredPlayers.map((p) => {
                const displayCopy = structuredClone(p);
                hydrateInjuryRehabStateInPlace(career, displayCopy);
                const inj = displayCopy.injury!;
                const healed = inj.daysRemaining <= 0;
                const progress = inj.rehabProgress ?? (healed
                  ? 100
                  : Math.max(0, Math.min(99, Math.round(((inj.daysTotal - inj.daysRemaining) / Math.max(1, inj.daysTotal)) * 100))));
                const stageNum = inj.rehabStage ?? 1;
                const stageLabel = inj.rehabStageLabel ?? '부상 진단';
                const readyForActivation = healed || stageNum === 7 || Boolean(inj.awaitingUserActivation);
                const canEarly = !readyForActivation && progress >= 60;
                const waitingFinalDays = !readyForActivation && inj.daysRemaining <= 1;
                const rehabUsedToday = !readyForActivation && !waitingFinalDays && hasUsedIntensiveRehabToday(career, p);
                const rehabCutDays = getIntensiveRehabCutDays(p);
                const rehabLimitReached = !readyForActivation && !waitingFinalDays && !rehabUsedToday && rehabCutDays <= 0;
                return (
                  <div key={p.id} className="py-3.5 space-y-2.5 text-xs">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => openPlayerCard(p.id)}
                            className="font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 hover:underline cursor-pointer"
                          >
                            {p.name}
                          </button>
                          <span className="text-slate-500">({p.position} · 만 {p.age}세)</span>
                          {inj.bodyPart && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                              {inj.bodyPart}
                            </span>
                          )}
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">{inj.severity}</span>
                          <span className="text-slate-600 dark:text-slate-300">— {inj.description}</span>
                          {inj.rehabDelegated && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-[10px] font-bold">
                              재활 위임 중
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-stats text-[11px]">
                          <span>잔여 {inj.daysRemaining}일 / 총 {inj.daysTotal}일</span>
                          {inj.estimatedReturnDate && (
                            <span className="text-slate-500">예상 복귀 {inj.estimatedReturnDate}</span>
                          )}
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">
                            {stageNum}/7단계 · {stageLabel} ({progress}%)
                          </span>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            컨디션 {inj.rehabCondition ?? 50}%
                          </span>
                          <span
                            className={
                              (inj.reinjuryRiskPct ?? 0) >= 25
                                ? 'text-rose-600 dark:text-rose-400 font-bold'
                                : (inj.reinjuryRiskPct ?? 0) >= 12
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            재발 위험 {inj.reinjuryRiskPct ?? 0}%
                          </span>
                        </div>
                        {/* 7단계 재활 파이프라인 스테퍼 */}
                        <div className="grid grid-cols-7 gap-1 pt-0.5">
                          {REHAB_STAGES.map((st) => {
                            const done = stageNum > st.stage || (readyForActivation && st.stage === 7);
                            const current = stageNum === st.stage && !done;
                            return (
                              <div
                                key={st.stage}
                                title={`${st.stage}단계: ${st.label}`}
                                className={`px-1 py-0.5 rounded text-center text-[10px] font-semibold truncate border ${
                                  done
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                                    : current
                                    ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                    : 'bg-slate-50 dark:bg-slate-900/60 text-slate-400 border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                {st.stage}.{st.shortLabel}
                              </div>
                            );
                          })}
                        </div>
                        {(inj.medicalOpinion || inj.coachOpinion) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] pt-1">
                            {inj.medicalOpinion && (
                              <div className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                                <strong className="text-sky-700 dark:text-sky-400">의료진:</strong> {inj.medicalOpinion}
                              </div>
                            )}
                            {inj.coachOpinion && (
                              <div className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                                <strong className="text-amber-700 dark:text-amber-400">코칭스태프:</strong> {inj.coachOpinion}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const res = togglePlayerRehabDelegation(career, p.id, !inj.rehabDelegated);
                              onUpdateCareer(res.nextCareer, res.backupSnapshot);
                              setNotice(
                                `${p.name} 선수의 재활 관리를 ${!inj.rehabDelegated ? '트레이닝 파트에 위임했습니다 (완치 후 자동 복귀).' : '직접 관리로 전환했습니다.'}`
                              );
                            } catch (err) {
                              setNotice(err instanceof Error ? err.message : '재활 위임 설정 오류');
                            }
                          }}
                          className={`px-2 py-1.5 rounded border text-[11px] font-semibold ${
                            inj.rehabDelegated
                              ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                          title="재활 단계 관리를 트레이닝 파트에 위임합니다. 완치된 선수는 승인하면 바로, 승인하지 않아도 3경기 뒤 자동으로 복귀합니다."
                        >
                          {inj.rehabDelegated ? '재활 위임 해제' : '재활 위임'}
                        </button>
                        {readyForActivation ? (
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                const res = approveRehabFirstTeamActivation(career, p.id);
                                onUpdateCareer(res.nextCareer, res.backupSnapshot);
                                setNotice(res.message);
                              } catch (err) {
                                setNotice(err instanceof Error ? err.message : '1군 복귀 승인 오류');
                              }
                            }}
                            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                          >
                            1군 복귀 등록 최종 승인
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={!canEarly}
                              onClick={() => {
                                try {
                                  const res = decideMedicalReturn(career, p.id, 'early');
                                  onUpdateCareer(res.nextCareer, res.backupSnapshot);
                                  setNotice(res.message);
                                } catch (err) {
                                  setNotice(err instanceof Error ? err.message : '조기 복귀 오류');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded border border-amber-500/70 text-amber-700 dark:text-amber-300 hover:bg-amber-600 hover:text-white disabled:opacity-40 font-bold"
                            >
                              조기 복귀 강행
                            </button>
                            <button
                              type="button"
                              disabled={waitingFinalDays || rehabUsedToday || rehabLimitReached}
                              title={
                                waitingFinalDays
                                  ? `${inj.daysRemaining}일 뒤 7단계(1군 복귀 가능)에 도달합니다`
                                  : rehabUsedToday
                                    ? '집중 재활은 선수당 하루 1번만 가능합니다'
                                    : rehabLimitReached
                                      ? '집중 재활은 부상 1건당 전체 기간의 30%까지만 줄일 수 있습니다'
                                      : undefined
                              }
                              onClick={() => {
                                try {
                                  const res = decideMedicalReturn(career, p.id, 'full');
                                  onUpdateCareer(res.nextCareer, res.backupSnapshot);
                                  setNotice(res.message);
                                } catch (err) {
                                  setNotice(err instanceof Error ? err.message : '의료 승인 오류');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {waitingFinalDays
                                ? `${inj.daysRemaining}일 뒤 복귀 가능`
                                : rehabUsedToday
                                  ? '오늘 집중 재활 완료'
                                  : rehabLimitReached
                                    ? '집중 재활 한도 도달'
                                    : `집중 재활 (-${rehabCutDays}일 · 1.2억)`}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Pro Baseball Player Profile Card Modal */}
      {selectedPlayer && (
        <div
          className="ui-popup fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedPlayer(null);
          }}
        >
          <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden max-h-[90vh] flex flex-col">
            <div
              className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-white"
              style={{
                background: `linear-gradient(120deg, ${KBO_TEAMS[selectedPlayer.teamId].primaryColor} 0%, ${KBO_TEAMS[selectedPlayer.teamId].secondaryColor} 100%)`,
              }}
            >
              <div className="flex items-center gap-3.5">
                <PlayerPortrait player={selectedPlayer} season={career.season} size="md" />
                <div>
                  <div className="text-[11px] font-semibold opacity-90 flex items-center gap-1.5 flex-wrap">
                    <span>
                      {KBO_TEAMS[selectedPlayer.teamId].name} ·{' '}
                      {selectedPlayer.uniformNumber !== undefined ? `No.${selectedPlayer.uniformNumber} · ` : ''}
                      {formatCompactPlayerPosition(selectedPlayer)} · {selectedPlayer.rosterTier}
                    </span>
                    <PlayerCategoryTag category={selectedPlayer.category} />
                    <NationalityBadge
                      nationality={getNationalityDisplay(selectedPlayer.nationality ?? '한국').label}
                      size="xs"
                      className="px-1.5 py-0.5 rounded bg-black/25 text-[10px] font-bold"
                    />
                  </div>
                  <h3 className="text-lg font-extrabold tracking-tight flex items-center gap-1.5 flex-wrap">
                    <span>{selectedPlayer.name}</span>
                    {selectedPlayer.isTwoWay && (
                      <span
                        className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded text-white shadow-sm ${
                          isTwoWayAutoDual(selectedPlayer)
                            ? 'bg-gradient-to-r from-violet-500 via-fuchsia-500 to-amber-400'
                            : 'bg-black/40'
                        }`}
                      >
                        {isTwoWayAutoDual(selectedPlayer) ? '투타 겸업' : selectedPlayer.role}
                      </span>
                    )}
                    {selectedPlayer.isTwoWay && selectedPlayer.teamId === career.playerTeamId && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const next = toggleTwoWayAutoDualMode(career, selectedPlayer.id);
                            onUpdateCareer(next);
                            setSelectedPlayer(next.players[selectedPlayer.id] ?? null);
                          }}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400/25 hover:bg-amber-400/35 text-amber-100 border border-amber-300/50 transition-colors"
                          title="투타 겸업 ON/OFF — 켜면 1군에서 선발 등판일 투수+지명타자, 비등판일에는 라인업에 배치한 경우에만 타자로 출전합니다."
                        >
                          {isTwoWayAutoDual(selectedPlayer) ? '투타 겸업 OFF' : '투타 겸업 ON'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = switchTwoWayPlayerRole(career, selectedPlayer.id);
                            onUpdateCareer(next);
                            setSelectedPlayer(next.players[selectedPlayer.id] ?? null);
                          }}
                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/20 hover:bg-white/30 text-white border border-white/40 transition-colors"
                          title="기본 등록 슬롯(투수 로테이션 ↔ 야수 라인업)을 전환합니다 (양면 기록 보존)"
                        >
                          {selectedPlayer.role === '투수' ? '주 슬롯: 타자(RF)' : '주 슬롯: 투수(SP)'}
                        </button>
                      </>
                    )}
                    {(() => {
                      const fTier = evaluateFranchiseStar(career, selectedPlayer).tier;
                      if (fTier === '일반') return null;
                      return (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/25 text-amber-200">
                          {fTier === '레전드' || fTier === '핵심 프랜차이즈' ? `★ ${fTier}` : fTier}
                        </span>
                      );
                    })()}
                    {selectedPlayer.isOneClubMan && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/25 text-amber-100">
                        원클럽맨
                      </span>
                    )}
                    {teamState.leadership?.captainPlayerId === selectedPlayer.id && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/25 text-white">
                        주장
                      </span>
                    )}
                    {teamState.leadership?.actingCaptainPlayerId === selectedPlayer.id && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/25 text-sky-200">
                        임시주장
                      </span>
                    )}
                  </h3>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {onSelectPlayer && (
                  <button
                    type="button"
                    onClick={() => {
                      const pid = selectedPlayer.id;
                      setSelectedPlayer(null);
                      onSelectPlayer(pid);
                    }}
                    className="px-2.5 py-1.5 rounded bg-black/25 hover:bg-black/40 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="통산 연도별 기록·수상·선수 비교가 포함된 전체 상세 모달로 열기"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>전체 상세</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPlayer(null)}
                  className="p-1.5 rounded bg-black/20 hover:bg-black/40 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto">
              <div className="grid grid-cols-3 gap-3 p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono-stats">
                <div>
                  <div className="text-slate-500 font-sans">현재 능력 / 잠재력</div>
                  <div className="text-base font-extrabold mt-0.5">
                    {selectedPlayer.ability} / {selectedPlayer.potential}
                  </div>
                  <div className="mt-1.5 h-1.5 bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                    <div
                      className="h-full bg-orange-600"
                      style={{ width: `${Math.min(100, selectedPlayer.ability)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">만 나이 · 연차 · 피로</div>
                  <div className="text-base font-extrabold mt-0.5">
                    {selectedPlayer.age}세 · {selectedPlayer.serviceYears <= 0 ? '신인' : `${selectedPlayer.serviceYears}년`}
                  </div>
                  <div className="text-[11px] text-slate-400 font-sans mt-0.5">
                    누적 피로도 {selectedPlayer.fatigue}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 font-sans">불만도 · 컨디션</div>
                  {(() => {
                    const disScore = getPlayerDissatisfaction(selectedPlayer);
                    const disLevel = getDissatisfactionLevel(disScore);
                    return (
                      <>
                        <div className="text-base font-extrabold mt-0.5">
                          <span
                            className={
                              disScore >= 80
                                ? 'text-rose-600 dark:text-rose-400'
                                : disScore >= 60
                                ? 'text-orange-600 dark:text-orange-400'
                                : disScore >= 40
                                ? 'text-amber-600 dark:text-amber-400'
                                : disScore >= 20
                                ? 'text-slate-700 dark:text-slate-200'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {disScore} ({disLevel})
                          </span>{' '}
                          <span className="text-xs text-slate-500">
                            폼 {selectedPlayer.form >= 0 ? `+${selectedPlayer.form}` : selectedPlayer.form}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-sans mt-0.5">
                          시즌 변화 {selectedPlayer.seasonRatingDelta >= 0 ? `+${selectedPlayer.seasonRatingDelta}` : selectedPlayer.seasonRatingDelta}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* 스카우팅 레이더 · 타구/무브먼트 차트 + 6탭 세부능력치 패널 (개막 대기 포함 상시 표시) */}
              {(() => {
                const modalBatProf =
                  selectedPlayer.role === '타자' || selectedPlayer.isTwoWay
                    ? (selectedPlayer.battingProfile ?? buildBattingProfile(selectedPlayer))
                    : null;
                const modalPitchRep =
                  selectedPlayer.role === '투수' || selectedPlayer.isTwoWay
                    ? (selectedPlayer.pitchRepertoire ?? buildPitchRepertoire(selectedPlayer))
                    : null;
                const modalGrowthLogs = (career.growthLogs ?? [])
                  .filter((g) => g.playerId === selectedPlayer.id)
                  .slice(-6)
                  .reverse();
                return (
                  <div className="space-y-3">
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center justify-items-center">
                      <ScoutingRadarChart
                        primaryAxes={extractPlayerRadarAxes(selectedPlayer)}
                        primaryLabel={selectedPlayer.name}
                        primaryColor={KBO_TEAMS[selectedPlayer.teamId].primaryColor}
                        title={selectedPlayer.role === '타자' ? '6툴 스카우팅 레이더' : '투구 프로필 레이더'}
                        size={196}
                      />
                      {selectedPlayer.role === '타자' ? (
                        <BatterSprayChart player={selectedPlayer} />
                      ) : (
                        <PitcherMovementChart player={selectedPlayer} />
                      )}
                    </div>
                    <OotpRatingsPanel
                      career={career}
                      player={selectedPlayer}
                      batProf={modalBatProf}
                      pitchRep={modalPitchRep}
                      playerGrowthLogs={modalGrowthLogs}
                    />
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="font-bold">계약 · 병역 · 상태 정보</div>
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 space-y-1">
                    <div>
                      {selectedPlayer.contract.status} ·{' '}
                      <span className="font-mono-stats font-bold text-slate-900 dark:text-white">
                        {selectedPlayer.contract.currency === 'USD' && selectedPlayer.contract.totalValue > 0
                          ? `${selectedPlayer.contract.years}년 총액 $${Math.round(selectedPlayer.contract.totalValue).toLocaleString()} (연봉 $${Math.round(selectedPlayer.contract.annualSalary).toLocaleString()} · 잔여 ${selectedPlayer.contract.yearsRemaining}년)`
                          : selectedPlayer.contract.currency === 'KRW' && selectedPlayer.contract.totalValue > 0
                            ? formatKrwContractSummary({
                                years: selectedPlayer.contract.years,
                                totalBillion: selectedPlayer.contract.totalValue,
                                annualSalaryBillion: selectedPlayer.contract.annualSalary,
                                signingBonusBillion: selectedPlayer.contract.signingBonus,
                                incentiveTotalBillion: selectedPlayer.contract.incentiveTotalBillion,
                                startSeason: selectedPlayer.contract.startSeason ?? career.season,
                              })
                            : `${selectedPlayer.contract.startSeason ?? career.season}~${
                                selectedPlayer.contract.endSeason ??
                                (selectedPlayer.contract.startSeason ?? career.season) +
                                  Math.max(0, selectedPlayer.contract.years - 1)
                              }시즌 (총 ${selectedPlayer.contract.years}년 / 잔여 ${selectedPlayer.contract.yearsRemaining}년)`}
                      </span>{' '}
                      · {selectedPlayer.contract.note ?? '세부 계약 정보 확인 중'}
                    </div>
                    {selectedPlayer.contract.pendingExtension && (
                      <div className="p-1.5 rounded bg-indigo-500/10 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-mono-stats text-[11px] font-semibold">
                        차기 연장 확정:{' '}
                        {formatKrwContractSummary({
                          years: selectedPlayer.contract.pendingExtension.years,
                          totalBillion: selectedPlayer.contract.pendingExtension.totalValue,
                          annualSalaryBillion: selectedPlayer.contract.pendingExtension.annualSalary,
                          signingBonusBillion: selectedPlayer.contract.pendingExtension.signingBonus,
                          incentiveTotalBillion: selectedPlayer.contract.pendingExtension.incentiveTotalBillion,
                          startSeason: selectedPlayer.contract.pendingExtension.startSeason,
                        })}
                        {' '}({selectedPlayer.contract.pendingExtension.startSeason}시즌 발효)
                      </div>
                    )}
                    {isPlayerOnNationalTeamDuty(selectedPlayer, career.gamesPlayed) && (
                      <div className="p-2 rounded bg-blue-500/15 border border-blue-500/40 text-blue-800 dark:text-blue-200 font-bold text-[11px] flex items-center gap-1.5">
                        <CountryFlag nationality="한국" size="xs" />
                        <span>
                          국가대표 소집 중 ({selectedPlayer.nationalTeamDuty?.tournamentName}) — 정규시즌 출장 불가 · R
                          {selectedPlayer.nationalTeamDuty?.endRound} 종료 후 자동 복귀
                        </span>
                      </div>
                    )}
                    {selectedPlayer.injury && (
                      <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 font-semibold text-[11px]">
                        부상 중: {selectedPlayer.injury.description} ({selectedPlayer.injury.severity}) · 잔여 {selectedPlayer.injury.daysRemaining}일
                      </div>
                    )}
                    {(() => {
                      const rAlert = getPlayerRetirementAlert(selectedPlayer, career.season);
                      const eAlert = getPlayerContractExpiryAlert(career, selectedPlayer);
                      const showExpiry = eAlert && eAlert.kind !== '연봉 재계약 예정';
                      const isOnBlockSel = tradeBlockIdSet.has(selectedPlayer.id);
                      if (!rAlert && !showExpiry && !selectedPlayer.markedForOffseasonRelease && !selectedPlayer.userTradeBlocked && !isOnBlockSel) return null;
                      return (
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold pt-0.5">
                          {selectedPlayer.userTradeBlocked && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                              <Lock className="w-2.5 h-2.5" />
                              트레이드 불가 설정
                            </span>
                          )}
                          {isOnBlockSel && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 border border-indigo-500/40">
                              <ArrowLeftRight className="w-2.5 h-2.5" />
                              트레이드 블록 등록중
                            </span>
                          )}
                          {showExpiry && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                              {eAlert.kind === 'FA 자격 만료'
                                ? `FA ${eAlert.faGrade}등급 만료 예정`
                                : '외국인 계약 만료 예정'}
                            </span>
                          )}
                          {rAlert && (
                            <span
                              title={rAlert.reason}
                              className={`px-1.5 py-0.5 rounded border ${
                                rAlert.level === '은퇴 유력'
                                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                  : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {rAlert.level} ({rAlert.probabilityPct}%)
                            </span>
                          )}
                          {selectedPlayer.markedForOffseasonRelease && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              시즌 종료 정리예정
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    <div className="text-[11px] font-mono-stats text-slate-500 space-y-0.5">
                      <div>
                        입단·지명 정보:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {selectedPlayer.acquisitionInfo?.label ??
                            (selectedPlayer.rosterTier === '육성'
                              ? '육성선수 등록'
                              : selectedPlayer.category !== '국내'
                              ? `${selectedPlayer.category} 영입 (${getNationalityDisplay(selectedPlayer.nationality).label})`
                              : '미확인')}
                        </strong>
                        {selectedPlayer.rosterTier === '육성' ? ' [현재 육성선수 신분]' : ''}
                      </div>
                      <div>
                        프로필:{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          생년월일 {selectedPlayer.birthDate ?? '미확인'} ·{' '}
                          {selectedPlayer.heightCm && selectedPlayer.weightKg
                            ? `${selectedPlayer.heightCm}cm/${selectedPlayer.weightKg}kg`
                            : '신체 미확인'}{' '}
                          · 투타 {formatThrowsBatsKorean(selectedPlayer.throws, selectedPlayer.bats, selectedPlayer)} · 출신교{' '}
                          {selectedPlayer.school ?? '미확인'}
                        </strong>
                      </div>
                      {selectedPlayer.previousLeagueClub && (
                        <div>
                          직전 소속 리그·구단:{' '}
                          <strong className="text-indigo-700 dark:text-indigo-300">
                            {selectedPlayer.previousLeagueClub}
                          </strong>
                        </div>
                      )}
                      <div className="flex items-center gap-1 flex-wrap">
                        <span>국적:</span>
                        <strong className="text-slate-800 dark:text-slate-200 inline-flex items-center">
                          <NationalityBadge
                            nationality={getNationalityDisplay(selectedPlayer.nationality ?? '한국').label}
                            size="xs"
                          />
                        </strong>{' '}
                        ·{' '}
                        {selectedPlayer.category === '국내'
                          ? `병역: ${formatMilitaryStatusLabel(
                              resolveDisplayMilitaryStatus(selectedPlayer),
                              selectedPlayer.category
                            )}${
                              isMilitaryServing(selectedPlayer.militaryStatus) &&
                              (selectedPlayer.militaryDischargeDate || selectedPlayer.militaryReturnSeason)
                                ? ` (${
                                    selectedPlayer.militaryDischargeDate
                                      ? `${selectedPlayer.militaryDischargeDate} 전역 예정`
                                      : `${selectedPlayer.militaryReturnSeason}시즌 R${selectedPlayer.militaryReturnRound ?? 62} 전역`
                                  })`
                                : selectedPlayer.militaryNote
                                ? ` (${selectedPlayer.militaryNote})`
                                : ''
                            }`
                          : `병역: 해당 없음 · KBO 적응도: ${selectedPlayer.kboAdaptation ?? 80}%`}
                        {selectedPlayer.overseasTrainingLocation
                          ? ` · 해외연수중(${selectedPlayer.overseasTrainingLocation}, ${selectedPlayer.overseasTrainingReturnRound}G 복귀)`
                          : ''}
                        {selectedPlayer.injuryHistoryCount
                          ? ` · 누적 부상 ${selectedPlayer.injuryHistoryCount}회`
                          : ''}
                        {selectedPlayer.rehabGamesLeft && selectedPlayer.rehabGamesLeft > 0
                          ? ` · 2군 재활 잔여 ${selectedPlayer.rehabGamesLeft}G`
                          : ''}
                        {selectedPlayer.tradeRequested ? ' · 이적 요청 중' : ''}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  {selectedPlayer.teamId === teamId && selectedPlayer.category === '국내' && selectedPlayer.rosterTier !== '육성' && (() => {
                    const isOnBlockSel = tradeBlockIdSet.has(selectedPlayer.id);
                    const blockIneligible = isOnBlockSel ? null : getTradeBlockIneligibilityReason(career, selectedPlayer);
                    const isBlockFull = !isOnBlockSel && tradeBlockIds.length >= MAX_TRADE_BLOCK_PLAYERS;
                    const isDisabled = !isOnBlockSel && (Boolean(blockIneligible) || isBlockFull);
                    return (
                      <button
                        type="button"
                        disabled={isDisabled}
                        onClick={() => handleToggleTradeBlock(selectedPlayer.id)}
                        title={
                          isOnBlockSel
                            ? '클릭하여 트레이드 블록에서 제외'
                            : blockIneligible ??
                              (isBlockFull
                                ? `트레이드 블록 정원(${MAX_TRADE_BLOCK_PLAYERS}명) 초과`
                                : '트레이드 블록에 등록하여 타 구단 오퍼를 받습니다.')
                        }
                        className={`w-full px-2.5 py-1.5 rounded border text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                          isOnBlockSel
                            ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700 cursor-pointer'
                            : isDisabled
                            ? 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                            : 'border-indigo-500/50 bg-indigo-50/60 dark:bg-indigo-950/25 text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 cursor-pointer'
                        }`}
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        <span>
                          {isOnBlockSel
                            ? `트레이드 블록 등록됨 (${tradeBlockIds.length}/${MAX_TRADE_BLOCK_PLAYERS} · 클릭 해제)`
                            : `트레이드 블록에 올리기 (${tradeBlockIds.length}/${MAX_TRADE_BLOCK_PLAYERS})`}
                        </span>
                      </button>
                    );
                  })()}
                  {selectedPlayer.teamId === teamId && selectedPlayer.category === '국내' && (
                    <button
                      type="button"
                      onClick={() => handleToggleTradeLock(selectedPlayer.id)}
                      className={`w-full px-2.5 py-1.5 rounded border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        selectedPlayer.userTradeBlocked
                          ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
                          : 'border-amber-500/50 bg-amber-50/60 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {selectedPlayer.userTradeBlocked
                          ? '트레이드 불가 설정됨 (클릭하여 해제)'
                          : '트레이드 불가로 설정 (타 구단 제안 차단)'}
                      </span>
                    </button>
                  )}
                  {canChangePitcherRole(career, selectedPlayer) && (
                    <div className="space-y-1">
                      <div className="font-bold">투수 보직</div>
                      <select
                        value={getPitcherAssignedRole(career, selectedPlayer)}
                        onChange={(e) =>
                          handleChangePitcherRole(selectedPlayer.id, e.target.value as AssignablePitcherRole)
                        }
                        className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                      >
                        {ASSIGNABLE_PITCHER_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      {selectedPlayer.ootpRatings?.pitching && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          선발 적합도 {Math.round(selectedPlayer.ootpRatings.pitching.starterFit)} · 불펜 적합도{' '}
                          {Math.round(selectedPlayer.ootpRatings.pitching.relieverFit)} · 체력{' '}
                          {selectedPlayer.ootpRatings.pitching.stamina}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="font-bold flex items-center justify-between gap-2">
                      <span>개별 집중 훈련</span>
                      {isPlayerAtPotentialCap(selectedPlayer) && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300/60 dark:border-amber-700/60">
                          잠재력 도달 · 실전 보정/감각 유지
                        </span>
                      )}
                    </div>
                    <select
                      value={selectedPlayer.trainingFocus ?? ''}
                      onChange={(e) =>
                        handleRosterAction(selectedPlayer.id, {
                          trainingFocus: (e.target.value || null) as TrainingFocus,
                        })
                      }
                      className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                    >
                      {getTrainingOptionsFor(selectedPlayer).map((opt) => (
                        <option key={opt ?? 'none'} value={opt ?? ''}>
                          {opt
                            ? isPlayerAtPotentialCap(selectedPlayer)
                              ? `${opt} 실전 보정 · 감각 유지`
                              : `${opt} 집중 훈련`
                            : '미배정'}
                        </option>
                      ))}
                    </select>
                    {selectedPlayer.trainingFocus ? (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {getTrainingFocusDescription(selectedPlayer.trainingFocus, selectedPlayer)}
                      </div>
                    ) : isPlayerAtPotentialCap(selectedPlayer) ? (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">
                        {computeRecommendedTrainingFocus(selectedPlayer).reason}
                      </div>
                    ) : null}
                  </div>
                  {selectedPlayer.role === '타자' && (
                    <div className="space-y-1">
                      <div className="font-bold flex items-center justify-between">
                        <span>신규 수비 포지션 훈련</span>
                        <span className="text-[10px] font-normal text-slate-400">숙련도 60+ 시 보조 포지션 획득</span>
                      </div>
                      <select
                        value={selectedPlayer.positionTrainingTarget ?? ''}
                        onChange={(e) => {
                          const target = (e.target.value || null) as Position | null;
                          const applied = handleRosterAction(selectedPlayer.id, {
                            positionTrainingTarget: target,
                          });
                          if (!applied) return;
                          setNotice(
                            target
                              ? `${selectedPlayer.name} 선수에게 [${target}] 신규 포지션 훈련을 배정했습니다.`
                              : `${selectedPlayer.name} 선수의 신규 포지션 훈련을 해제했습니다.`
                          );
                        }}
                        className="w-full px-2.5 py-1.5 rounded border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-950 font-semibold"
                      >
                        <option value="">훈련 안 함 (주 포지션 유지)</option>
                        {ALL_FIELD_POSITIONS.filter((fp) => fp !== selectedPlayer.position).map((fp) => {
                          const curProf = getPositionProficiency(selectedPlayer, fp);
                          return (
                            <option key={fp} value={fp}>
                              {fp} 포지션 훈련 (현재 숙련도 {curProf}/100)
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="font-bold">등번호 배정 · 변경 (영구결번/중복 차단)</div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={selectedPlayer.rosterTier === '육성' ? 100 : 0}
                        max={selectedPlayer.rosterTier === '육성' ? 149 : 99}
                        placeholder={`현재 #${selectedPlayer.uniformNumber ?? '—'}`}
                        value={uniformDraft}
                        onChange={(e) => setUniformDraft(e.target.value)}
                        className="w-24 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (uniformDraft.trim() === '') return;
                          const num = Number(uniformDraft);
                          if (!Number.isInteger(num)) return;
                          try {
                            const { nextCareer, backupSnapshot } = changePlayerUniformNumber(
                              career,
                              selectedPlayer.id,
                              num
                            );
                            onUpdateCareer(nextCareer, backupSnapshot);
                            setSelectedPlayer(nextCareer.players[selectedPlayer.id]);
                            setUniformDraft('');
                            setNotice(`${selectedPlayer.name} 등번호를 #${num}번으로 변경했습니다.`);
                          } catch (err) {
                            setNotice(err instanceof Error ? err.message : '등번호 변경 오류');
                          }
                        }}
                        className="px-3 py-1.5 rounded bg-slate-900 dark:bg-indigo-600 text-white font-bold"
                      >
                        등번호 변경
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {selectedPlayer.role === '타자' && (
                <div className="space-y-1.5">
                  <div className="font-bold flex items-center justify-between">
                    <span>포지션별 수비 숙련도 (0~100)</span>
                    <span className="text-[10px] font-normal text-slate-400">
                      80+ 주전급 · 60~79 보조 적합 · 60 미만 수비 페널티
                    </span>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 font-mono-stats">
                    {ALL_FIELD_POSITIONS.map((fp) => {
                      const eff = computeEffectiveFieldingAtPosition(selectedPlayer, fp);
                      const isPrim = selectedPlayer.position === fp;
                      const isSec = selectedPlayer.secondaryPositions?.includes(fp);
                      const isTrain = selectedPlayer.positionTrainingTarget === fp;
                      return (
                        <div
                          key={fp}
                          title={`${fp}: 숙련도 ${eff.proficiency}/100 (${eff.tierLabel}${eff.penalty > 0 ? ` · 수비 -${Math.round(eff.penalty)}` : ''})`}
                          className={`p-1.5 rounded border text-center ${
                            isPrim
                              ? 'border-orange-500/70 bg-orange-500/10'
                              : isSec
                                ? 'border-emerald-500/50 bg-emerald-500/10'
                                : isTrain
                                  ? 'border-indigo-500/60 bg-indigo-500/10'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                          }`}
                        >
                          <div className="text-[10px] font-bold">
                            {fp}
                            {isPrim ? '★' : ''}
                          </div>
                          <div
                            className={`text-xs font-extrabold ${
                              eff.proficiency >= 80
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : eff.proficiency >= 60
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : eff.proficiency >= 45
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-400'
                            }`}
                          >
                            {eff.proficiency}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedPlayer.isTwoWay ? (
                <div className="space-y-1.5">
                  <div className="font-bold flex items-center justify-between gap-2">
                    <span>시즌 투타겸업 누적 (실시간 동시 집계)</span>
                    <span className="text-[10px] font-semibold text-violet-600 dark:text-violet-300">
                      {isTwoWayAutoDual(selectedPlayer)
                        ? '선발 등판일 SP+DH 출전 · 비등판일은 라인업에 넣으면 타자 출전'
                        : `${selectedPlayer.role} 단일 모드`}
                    </span>
                  </div>
                  {(() => {
                    const sn = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
                    const ps = getPlayerSeasonPitcherStats(selectedPlayer) ?? emptyPitcherStats(false);
                    const b = getPlayerSeasonBatterStats(selectedPlayer) ?? emptyBatterStats(false);
                    return (
                      <div className="space-y-1">
                        <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 font-mono-stats">
                          <span className="font-sans font-bold text-sky-600 dark:text-sky-400 mr-1.5">[투구]</span>
                          {sn(ps.G)}경기 ({sn(ps.GS)}선발) · {formatIP(sn(ps.outs))}이닝 · {sn(ps.W)}승 {sn(ps.L)}패 · ERA{' '}
                          {formatRate2(calcERA(sn(ps.ER), sn(ps.outs)))} · WHIP{' '}
                          {formatRate2(calcWHIP(sn(ps.H), sn(ps.BB), sn(ps.outs)))} · 탈삼진 {sn(ps.SO)} · 볼넷 {sn(ps.BB)}
                        </div>
                        <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 font-mono-stats">
                          <span className="font-sans font-bold text-amber-600 dark:text-amber-400 mr-1.5">[타격]</span>
                          {sn(b.G)}경기 · {sn(b.PA)}타석 · 타/출/장 {formatSlashLine(b)} · {sn(b.H)}안타 ·{' '}
                          {sn(b.HR)}홈런 · {sn(b.RBI)}타점 · {sn(b.BB)}볼넷 · OPS {formatRate3(calcOPS(b))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : selectedPlayer.role === '타자' ? (
                <div className="space-y-1">
                  <div className="font-bold">시즌 타격 누적</div>
                  {(() => {
                    const b = selectedPlayer.stats as BatterStats;
                    const kt = selectedPlayer.ktSeriesBatting;
                    return (
                      <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 font-mono-stats space-y-1">
                        <div>
                          경기 {b.G ?? '미집계'} · 타석 {b.PA ?? '미집계'} · 홈런{' '}
                          {b.HR ?? `${b.confirmedMinHR ?? 0}+`} · 타점{' '}
                          {b.RBI ?? `${b.confirmedMinRBI ?? 0}+`}
                        </div>
                        <div data-testid="quick-batting-detail">
                          타/출/장 <strong>{formatSlashLine(b)}</strong> · OPS {formatRate3(calcOPS(b))}
                        </div>
                        <div>
                          안타 {b.H ?? 0} · 볼넷 {b.BB ?? 0} · 삼진 {b.SO ?? 0} · 득점 {b.R ?? 0} · 도루 {b.SB ?? 0}
                        </div>
                        {kt && (
                          <div className="team-accent-text">
                            KT 3연전 이후 완전집계: {kt.AB}타수 {kt.H}안타 · 타율{' '}
                            {formatRate3(calcAVG(kt.H, kt.AB))} · OPS {formatRate3(calcOPS(kt))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="font-bold">시즌 투구 누적</div>
                  {(() => {
                    const ps = selectedPlayer.stats as PitcherStats;
                    return (
                      <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 font-mono-stats">
                        {ps.G ?? 0}경기 · {formatIP(ps.outs)}이닝 · {ps.W ?? 0}승 {ps.L ?? 0}패{' '}
                        {ps.SV ?? 0}세이브 {ps.HLD ?? 0}홀드
                        <div data-testid="quick-pitching-detail">
                          ERA <strong>{formatRate2(calcERA(ps.ER, ps.outs))}</strong> · WHIP{' '}
                          <strong>{formatRate2(calcWHIP(ps.H, ps.BB, ps.outs))}</strong>
                        </div>
                        <div>
                          탈삼진 {ps.SO ?? 0} · 볼넷 {ps.BB ?? 0} · 피안타 {ps.H ?? 0} · 피홈런 {ps.HR ?? 0}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* KBO 통산 기록 (실시간 시즌 누적 자동 합산) */}
              {(() => {
                if (selectedPlayer.isTwoWay) {
                  const dual = getTwoWayLiveCareerStats(selectedPlayer);
                  const cb = dual.batting;
                  const cp = dual.pitching;
                  const cAvg = cb.AB > 0 ? cb.H / cb.AB : 0;
                  const { obp: cObp, slg: cSlg } = computeCareerBattingRates(selectedPlayer);
                  const cEra = calcERA(cp.ER, cp.outs);
                  return (
                    <div className="space-y-1.5">
                      <div className="font-bold flex items-center justify-between">
                        <span>KBO 통산 투타겸업 기록 (실시간 반영)</span>
                        <span className="text-[10px] font-normal text-slate-400">
                          경기 진행 시 자동 갱신
                        </span>
                      </div>
                      <div className="p-2.5 rounded border team-accent-surface font-mono-stats text-slate-800 dark:text-slate-200">
                        <span className="font-sans font-bold text-sky-600 dark:text-sky-400 mr-1.5">[투구]</span>
                        통산 {cp.G}경기 · {formatIP(cp.outs)}이닝 · {cp.W}승 {cp.L}패 {cp.SV}세이브 {cp.HLD}홀드 · ERA {formatRate2(cEra)} · 탈삼진 {cp.SO}
                      </div>
                      <div className="p-2.5 rounded border team-accent-surface font-mono-stats text-slate-800 dark:text-slate-200">
                        <span className="font-sans font-bold text-amber-600 dark:text-amber-400 mr-1.5">[타격]</span>
                        통산 {cb.G}경기 · 타율 {formatRate3(cAvg)} · {cb.H}안타 · {cb.HR}홈런 · {cb.RBI}타점 · {cb.R}득점 · {cb.SB}도루 · OPS {formatRate3(cObp + cSlg)}
                      </div>
                    </div>
                  );
                }
                const liveCareer = getLiveCareerStats(selectedPlayer);
                if (selectedPlayer.role === '타자' && 'AB' in liveCareer) {
                  const cb = liveCareer;
                  const cAvg = cb.AB > 0 ? cb.H / cb.AB : 0;
                  const { obp: cObp, slg: cSlg } = computeCareerBattingRates(selectedPlayer);
                  return (
                    <div className="space-y-1">
                      <div className="font-bold flex items-center justify-between">
                        <span>KBO 통산 타격 기록 (실시간 반영)</span>
                        <span className="text-[10px] font-normal text-slate-400">
                          경기 진행 시 자동 갱신
                        </span>
                      </div>
                      <div className="p-2.5 rounded border team-accent-surface font-mono-stats text-slate-800 dark:text-slate-200">
                        통산 {cb.G}경기 · 타율 {formatRate3(cAvg)} · {cb.H}안타 · {cb.HR}홈런 · {cb.RBI}타점 · {cb.R}득점 · {cb.SB}도루 · OPS {formatRate3(cObp + cSlg)}
                      </div>
                    </div>
                  );
                }
                if (selectedPlayer.role === '투수' && 'outs' in liveCareer) {
                  const cp = liveCareer;
                  const cEra = calcERA(cp.ER, cp.outs);
                  return (
                    <div className="space-y-1">
                      <div className="font-bold flex items-center justify-between">
                        <span>KBO 통산 투구 기록 (실시간 반영)</span>
                        <span className="text-[10px] font-normal text-slate-400">
                          경기 진행 시 자동 갱신
                        </span>
                      </div>
                      <div className="p-2.5 rounded border team-accent-surface font-mono-stats text-slate-800 dark:text-slate-200">
                        통산 {cp.G}경기 · {formatIP(cp.outs)}이닝 · {cp.W}승 {cp.L}패 {cp.SV}세이브 {cp.HLD}홀드 · ERA {formatRate2(cEra)} · 탈삼진 {cp.SO}
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {selectedPlayer.futuresStats && selectedPlayer.futuresStats.G > 0 && (
                <div className="space-y-1">
                  <div className="font-bold">2군 퓨처스리그 누적 기록</div>
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 font-mono-stats text-slate-600 dark:text-slate-300">
                    {selectedPlayer.role === '타자'
                      ? `${selectedPlayer.futuresStats.G}G · 타율 ${formatRate3(
                          selectedPlayer.futuresStats.AB > 0
                            ? selectedPlayer.futuresStats.H / selectedPlayer.futuresStats.AB
                            : 0
                        )} (${selectedPlayer.futuresStats.H}/${selectedPlayer.futuresStats.AB}) · ${selectedPlayer.futuresStats.HR}HR · ${selectedPlayer.futuresStats.RBI}RBI`
                      : `${selectedPlayer.futuresStats.G}G · ${formatIP(selectedPlayer.futuresStats.outs)}이닝 · ${selectedPlayer.futuresStats.W}승 ${selectedPlayer.futuresStats.L}패 · ERA ${formatRate2(
                          calcERA(selectedPlayer.futuresStats.ER, selectedPlayer.futuresStats.outs)
                        )} · 탈삼진 ${selectedPlayer.futuresStats.SO}`}
                  </div>
                </div>
              )}

              {/* Player-specific Growth Logs */}
              {(() => {
                const pLogs = career.growthLogs.filter((g) => g.playerId === selectedPlayer.id);
                if (pLogs.length === 0) return null;
                return (
                  <div className="space-y-1">
                    <div className="font-bold">최근 성장 · 평가 내역</div>
                    <div className="space-y-1">
                      {pLogs.slice(-3).reverse().map((g) => (
                        <div
                          key={g.id}
                          className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                        >
                          <div className="font-mono-stats font-bold">
                            {g.round}G · {g.prevAbility}→{g.nextAbility} ({g.delta > 0 ? `+${g.delta}` : g.delta})
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{g.reason}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Morale Meeting + Quick 1군/2군 Move */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                {notice && (
                  <div className="px-3 py-2 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs font-semibold">
                    {notice}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 team-accent-text" />
                    <span>선수 면담 및 엔트리 이동</span>
                  </div>
                  {selectedPlayer.rosterTier === '1군' ? (
                    <button
                      type="button"
                      onClick={() => handleDemote(selectedPlayer.id)}
                      className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                    >
                      2군 강등(말소) ↓
                    </button>
                  ) : selectedPlayer.rosterTier === '육성' ? (
                    (() => {
                      const audit = checkDevelopmentalConversionEligibility(career, selectedPlayer.id, teamId);
                      const isConfirming = confirmReleaseDevId === selectedPlayer.id;
                      return (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            disabled={!audit.eligible}
                            onClick={() => handleConvertDevPlayer(selectedPlayer.id)}
                            title={
                              audit.eligible
                                ? `정식선수(2군)로 전환합니다. (${audit.draftAuditNote})`
                                : audit.reasons.join(' / ')
                            }
                            className={`px-3 py-1 rounded font-bold text-xs ${
                              audit.eligible
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            정식선수 전환 (2군)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReleaseDevPlayer(selectedPlayer.id)}
                            onBlur={() => {
                              if (isConfirming) setConfirmReleaseDevId(null);
                            }}
                            title="육성선수 위약금 없이 자유 방출"
                            className={`px-3 py-1 rounded font-bold text-xs border cursor-pointer ${
                              isConfirming
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : 'border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            }`}
                          >
                            {isConfirming ? '자유 방출 확인?' : '육성 자유 방출'}
                          </button>
                        </div>
                      );
                    })()
                  ) : selectedPlayer.overseasTrainingLocation ? (
                    <button
                      type="button"
                      disabled
                      title={`${selectedPlayer.overseasTrainingLocation} 해외연수 중${selectedPlayer.overseasTrainingReturnRound ? ` (R${selectedPlayer.overseasTrainingReturnRound} 복귀 예정)` : ''} — 복귀 후 1군 등록 가능`}
                      className="px-3 py-1 rounded border border-sky-300 dark:border-sky-800 text-sky-600 dark:text-sky-400 font-semibold cursor-not-allowed"
                    >
                      해외연수중 (1군 콜업 불가)
                    </button>
                  ) : isMilitaryServing(selectedPlayer.militaryStatus) ? (
                    <button
                      type="button"
                      disabled
                      title={`${selectedPlayer.militaryReturnSeason ? `${selectedPlayer.militaryReturnSeason}시즌 ` : ''}상무 전역 후 원소속팀 복귀 시 1군 등록 가능`}
                      className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500 font-semibold cursor-not-allowed"
                    >
                      상무 복무중 (1군 콜업 불가)
                    </button>
                  ) : isPlayerBlockedFromFirstTeamByRehab(selectedPlayer) ? (
                    <button
                      type="button"
                      disabled
                      title={`재활 ${selectedPlayer.injury?.rehabStage ?? 1}단계(${selectedPlayer.injury?.rehabStageLabel ?? '치료 및 회복'}) 진행 중 — 재활 7단계(1군 복귀 가능) 도달 후 최종 승인 필요`}
                      className="px-3 py-1 rounded border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-semibold cursor-not-allowed"
                    >
                      재활중 · {selectedPlayer.injury?.rehabStage ?? 1}/7단계 (1군 콜업 불가)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleCallUp(selectedPlayer.id)}
                      className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    >
                      1군 콜업 ↑
                    </button>
                  )}
                </div>
                {(() => {
                  const disScore = getPlayerDissatisfaction(selectedPlayer);
                  const disLevel = getDissatisfactionLevel(disScore);
                  const gate = canHoldPlayerMeeting(career, selectedPlayer);
                  const resist = getReSignResistanceAssessment(career, selectedPlayer);
                  const causes = selectedPlayer.activeDissatisfactionCauses ?? [];
                  return (
                    <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          불만도 {disScore}/100 ({disLevel})
                          {causes.length > 0 ? ` · 원인: ${causes.join(', ')}` : ' · 특이 불만 없음'}
                        </span>
                        {disScore >= 80 && (
                          <span className="font-bold text-rose-600 dark:text-rose-400">
                            재계약 거부 위험 {resist.refusalRiskPct}%
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={
                            disScore >= 80
                              ? 'h-full bg-rose-600'
                              : disScore >= 60
                              ? 'h-full bg-orange-500'
                              : disScore >= 40
                              ? 'h-full bg-amber-500'
                              : disScore >= 20
                              ? 'h-full bg-slate-400'
                              : 'h-full bg-emerald-500'
                          }
                          style={{ width: `${disScore}%` }}
                        />
                      </div>
                      {selectedPlayer.pendingMeetingFollowUp && (
                        <div className="text-[11px] text-indigo-700 dark:text-indigo-300">
                          면담 후속 검증 ({selectedPlayer.pendingMeetingFollowUp.action}):{' '}
                          {selectedPlayer.pendingMeetingFollowUp.resolved
                            ? selectedPlayer.pendingMeetingFollowUp.outcomeNote
                            : '실제 출전·계약·기용 조치 결과에 따라 불만이 반영됩니다.'}
                        </div>
                      )}
                      {!gate.allowed && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {gate.reason}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {GM_MEETING_ACTIONS.map((action) => (
                          <button
                            key={action}
                            type="button"
                            disabled={!gate.allowed}
                            onClick={() => handleMeeting(selectedPlayer.id, action)}
                            className={`px-3 py-1.5 rounded border text-xs font-semibold transition-colors ${
                              gate.allowed
                                ? 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-white cursor-pointer'
                                : 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                            }`}
                          >
                            {action}
                          </button>
                        ))}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        * 불만 40 이상 시 면담 가능 · 동일 선수 30일 쿨다운 · 트레이드 검토 시에도 자동 이적 없음 (단장 최종 승인 필수)
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
