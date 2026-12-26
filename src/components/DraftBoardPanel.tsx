import { useUiMotionReduced } from '../utils/uiMotion';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Award,
  CalendarClock,
  Crown,
  FastForward,
  LayoutGrid,
  Lock,
  Play,
  Search,
  Sparkles,
  StepForward,
  X,
} from 'lucide-react';
import { audioManager } from '../audio/audioManager';
import { getDraftCandidateDisplayRange, getRecommendedDraftCandidates } from '../data/draftPool';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { TEAM_UI_THEMES } from '../data/realKboHistories';
import { getRookieDraftScheduleInfo } from '../engine/calendarEngine';
import { computeReverseDraftOrder } from '../engine/franchiseSystems';
import {
  advanceDraftUntilUserTurn,
  autoCompleteRemainingDraft,
  pickDraftCandidateForUser,
  scoutDraftCandidate,
  stepNextDraftPick,
  syncUpcomingSeasonDraftState,
} from '../engine/transactions';
import { getDraftPickingTeamForSlot } from '../engine/salaryCapEngine';
import { CareerSave, DraftCandidate, DraftPickProvenance, DraftState, TeamId } from '../types/kbo';
import { getHandednessBadgeClass, resolveCandidateHandedness } from '../utils/handedness';
import { TeamLogo } from './TeamLogo';
import { DraftOpeningCinematic, DraftPickCinematic } from './DraftCinematics';
import {
  collectNewDraftCinematicPicks,
  DRAFT_CINEMATIC_DISABLED_STORAGE_KEY,
  DraftPickCinematicData,
  getDraftCinematicBackgroundUrls,
  getDraftOpeningSeenStorageKey,
} from '../engine/draftCinematicEngine';

type DraftCinematicQueueItem =
  | { kind: 'opening'; key: string; season: number; teamCount: number; isExpansionMode: boolean }
  | { kind: 'pick'; key: string; data: DraftPickCinematicData };

function readLocalFlag(key: string): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeLocalFlag(key: string, on: boolean): void {
  try {
    if (on) window.localStorage.setItem(key, '1');
    else window.localStorage.removeItem(key);
  } catch {
    /* 저장소 사용 불가 환경은 무시 (연출 설정만 유지되지 않음) */
  }
}

type DraftPickItem = DraftState['picks'][number];

interface DraftBoardPanelProps {
  career: CareerSave;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onCompletedAction?: React.ReactNode;
}

const GRADE_STYLE: Record<NonNullable<DraftCandidate['scoutGrade']>, string> = {
  S: 'border-orange-500/60 bg-orange-500/15 text-orange-700 dark:text-orange-300',
  'A+': 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  A: 'border-sky-500/50 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  'B+': 'border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  B: 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
  C: 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400',
};

type DraftOrderRoundTab = number | 'PRIORITY' | 'EXTRA' | 'ALL';

function formatDraftRoundShort(round: number): string {
  if (round === 0) return '우선 지명';
  if (round === 101) return '추가 특별';
  return `${round}R`;
}

function formatDraftRoundFull(round: number): string {
  if (round === 0) return '특별 우선 지명';
  if (round === 101) return '1R 직후 추가 특별 지명';
  return `${round}라운드`;
}

function mapRoundToOrderTab(round: number): DraftOrderRoundTab {
  if (round === 0) return 'PRIORITY';
  if (round === 101) return 'EXTRA';
  return Math.max(1, Math.min(11, round));
}

export const DraftBoardPanel: React.FC<DraftBoardPanelProps> = ({
  career,
  fogOfWarScouting = false,
  onUpdateCareer,
  onCompletedAction,
}) => {
  const prefersReducedMotion = useUiMotionReduced();
  const [roleFilter, setRoleFilter] = useState<'전체' | '투수' | '타자'>('전체');
  const [originFilter, setOriginFilter] = useState<'전체' | '고졸' | '대학' | '독립리그'>('전체');
  const [handFilter, setHandFilter] = useState<'전체' | '우투' | '좌투' | '우타' | '좌타' | '양타'>('전체');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [orderViewMode, setOrderViewMode] = useState<'CURRENT' | 'NEXT_PREVIEW'>(() =>
    career.draftState.completed && career.phase !== 'EXPANSION_SETUP' ? 'NEXT_PREVIEW' : 'CURRENT'
  );
  const [selectedOrderRound, setSelectedOrderRound] = useState<DraftOrderRoundTab>(() =>
    career.draftState.completed ? 1 : mapRoundToOrderTab(career.draftState.currentRound)
  );
  const [round1Spotlight, setRound1Spotlight] = useState<{
    pick: DraftPickItem;
    school: string;
    grade: string;
    scoutTag?: string;
    isMyTeam: boolean;
  } | null>(null);
  const autoUpgradedDraftKeyRef = useRef<string>('');
  // DRAFT NIGHT CINEMATIC: 확정된 1라운드 지명을 실제 지명 순서대로 1개씩 재생 (동시 재생 없음 · 표시 전용)
  const [cinematicQueue, setCinematicQueue] = useState<DraftCinematicQueueItem[]>([]);
  const [draftCinematicDisabled, setDraftCinematicDisabled] = useState<boolean>(() =>
    readLocalFlag(DRAFT_CINEMATIC_DISABLED_STORAGE_KEY)
  );
  const draftCinematicUrls = useMemo(() => getDraftCinematicBackgroundUrls(), []);
  // 드래프트 진입 시 배경 3종 사전 로딩
  useEffect(() => {
    for (const url of [draftCinematicUrls.mainStage, draftCinematicUrls.firstPick, draftCinematicUrls.roundOne]) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    }
  }, [draftCinematicUrls]);

  const ds = career.draftState;
  const draftSchedule = getRookieDraftScheduleInfo(career);
  const pendingDraftedKeys = useMemo(() => {
    const set = new Set<string>();
    for (const entry of career.pendingDraftedRookies ?? []) {
      const p = entry.player;
      set.add(`${p.teamId}:${p.name}`);
      if (p.rookieInfo?.draftId !== undefined) {
        set.add(`id:${p.rookieInfo.draftId}`);
      }
    }
    return set;
  }, [career.pendingDraftedRookies]);
  const isPickPendingArrival = (pk: DraftPickItem): boolean => {
    if (pendingDraftedKeys.has(`id:${pk.candidateId}`) || pendingDraftedKeys.has(`${pk.teamId}:${pk.playerName}`)) {
      return true;
    }
    // 다음 시즌 드래프트(ds.season > career.season)는 선수단에 아직 합류하지 않은 미공개 상태
    if (ds.season > career.season) {
      const alreadyJoined = Object.values(career.players).some(
        (pl) => pl.teamId === pk.teamId && pl.rookieInfo?.draftId === pk.candidateId && pl.draftYear === ds.season
      );
      return !alreadyJoined;
    }
    return false;
  };
  const getPickRangeDisplay = (pk: DraftPickItem) => {
    const cand = ds.candidates.find((c) => c.id === pk.candidateId);
    return getDraftCandidateDisplayRange(career.careerId, {
      id: pk.candidateId,
      ability: pk.ability,
      potential: pk.potential,
      scoutedAbility: cand?.scoutedAbility ?? pk.ability,
      scoutedPotential: cand?.scoutedPotential ?? pk.potential,
      scoutAccuracy: cand?.scoutAccuracy ?? (pk.candidateId <= 10 ? '보통' : '미확인'),
    });
  };
  const isPickFogged = (pk: DraftPickItem): boolean => {
    if (isPickPendingArrival(pk)) return true;
    if (!fogOfWarScouting || pk.teamId === career.playerTeamId) return false;
    const cand = ds.candidates.find((c) => c.id === pk.candidateId);
    return cand?.scoutAccuracy !== '정밀';
  };

  // 기존 세이브 보정: 새 시즌(career.season)에 진입했는데 이전 연도 완료 드래프트(ds.season <= career.season)에 머물러 있으면 차기 드래프트 즉시 개설
  // (단, 제11구단 창단 준비 단계 EXPANSION_SETUP에서는 2027 창단 드래프트 결과를 그대로 유지)
  useEffect(() => {
    if (career.phase === 'EXPANSION_SETUP') return;
    if (!ds.completed || ds.season > career.season) return;
    const key = `${career.careerId}-${career.season}-${ds.season}`;
    if (autoUpgradedDraftKeyRef.current === key) return;
    autoUpgradedDraftKeyRef.current = key;
    const res = syncUpcomingSeasonDraftState(career);
    if (res.upgraded) {
      onUpdateCareer(res.nextCareer);
    }
  }, [career, ds.completed, ds.season, onUpdateCareer]);

  useEffect(() => {
    if (ds.completed) {
      setOrderViewMode(career.phase === 'EXPANSION_SETUP' ? 'CURRENT' : 'NEXT_PREVIEW');
    } else {
      setOrderViewMode('CURRENT');
      setSelectedOrderRound((prev) => (prev === 'ALL' ? 'ALL' : mapRoundToOrderTab(ds.currentRound)));
    }
  }, [career.phase, ds.completed, ds.currentRound, ds.season]);

  // 차기 연도 드래프트(ds.season + 1) 예상 순번 및 지명권 트레이드 현황 계산
  const nextYearPreview = useMemo(() => {
    const activeTeams = getActiveTeamIds(career);
    const expectedCount = activeTeams.length;
    const previewSeason = ds.season + 1;
    const baseOrder: TeamId[] =
      career.nextSeasonDraftOrder && career.nextSeasonDraftOrder.length === expectedCount
        ? [...career.nextSeasonDraftOrder]
        : career.gamesLedger.length > 0
        ? computeReverseDraftOrder(career)
        : ds.draftOrder && ds.draftOrder.length === expectedCount
        ? [...ds.draftOrder]
        : [...activeTeams];

    const relevantTrades = (career.tradedDraftPicks ?? []).filter((t) => {
      if (t.targetDraftSeason !== undefined) {
        return t.targetDraftSeason === previewSeason;
      }
      // 드래프트가 이미 완료된 뒤 기록된 무지정 트레이드는 차기 연도 드래프트용으로 표시
      return ds.completed;
    });

    const provenance: DraftPickProvenance[] = [];
    for (let r = 1; r <= 11; r += 1) {
      for (const origTid of baseOrder) {
        const traded = relevantTrades.find((t) => t.round === r && t.originalTeamId === origTid);
        provenance.push({
          round: r,
          originalTeamId: origTid,
          ownerTeamId: traded ? traded.ownerTeamId : origTid,
          acquiredViaTradeNote: traded?.acquiredViaTradeNote,
          acquiredDate: traded?.acquiredDate,
          targetDraftSeason: previewSeason,
        });
      }
    }

    const standingSeasonLabel =
      career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season
        ? career.season - 1
        : career.season;
    const orderSourceLabel =
      career.nextSeasonDraftOrder && career.nextSeasonDraftOrder.length === expectedCount
        ? `${standingSeasonLabel}시즌 최종 순위 역순 확정`
        : career.gamesLedger.length > 0
        ? `현재 ${career.season} 정규시즌 순위 역순 기준 (실시간 변동)`
        : '전년도 기본 순번 기준';

    return {
      season: previewSeason,
      baseOrder,
      provenance,
      orderSourceLabel,
    };
  }, [career, ds.season, ds.completed, ds.draftOrder]);
  const isDraftLocked = draftSchedule.isLockedBeforeDate;
  const hasPickSchedule = Boolean(ds.pickSchedule && ds.pickSchedule.length > 0);
  const currentScheduleSlot = hasPickSchedule
    ? ds.pickSchedule![ds.currentSlotIndex ?? ds.picks.length] ?? null
    : null;
  const totalDraftPicksCount = hasPickSchedule
    ? ds.pickSchedule!.length
    : ds.draftOrder.length * 11;
  // Expanded manual picking to ALL rounds (110 picks for 10 clubs; 128/123/121 picks for 11 clubs), unlocked strictly from official draft date
  const isManualRounds = !ds.completed && !isDraftLocked && (hasPickSchedule ? Boolean(currentScheduleSlot) : ds.currentRound <= 11);
  const activeRoundOrder =
    ds.currentRound === 1 && ds.round1DraftOrder && ds.round1DraftOrder.length === ds.draftOrder.length
      ? ds.round1DraftOrder
      : ds.draftOrder;
  const currentPickingTeam = !ds.completed
    ? currentScheduleSlot
      ? currentScheduleSlot.kind === 'REGULAR'
        ? getDraftPickingTeamForSlot(ds, currentScheduleSlot.round, currentScheduleSlot.pickInRound)
        : currentScheduleSlot.teamId
      : ds.currentRound <= 11
      ? getDraftPickingTeamForSlot(ds, ds.currentRound, ds.currentPickInRound)
      : null
    : null;
  const isUserTurn = Boolean(isManualRounds && currentPickingTeam === career.playerTeamId);
  const overallPickNo = currentScheduleSlot
    ? currentScheduleSlot.slotIndex
    : (Math.max(1, ds.currentRound) - 1) * ds.draftOrder.length + ds.currentPickInRound;

  useEffect(() => {
    if (!round1Spotlight) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setRound1Spotlight(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [round1Spotlight]);

  const triggerRound1EffectIfApplicable = (prevPickCount: number, nextCareer: CareerSave) => {
    if (!draftCinematicDisabled) {
      queueDraftCinematics(prevPickCount, nextCareer);
      return;
    }
    const newPicks = nextCareer.draftState.picks.slice(prevPickCount);
    // Prefer user's Priority / Round 1 pick if multiple picks occurred in one step, else latest Round 1 pick
    const myR1 = newPicks.find((p) => p.round <= 1 && p.teamId === nextCareer.playerTeamId);
    const anyR1 = [...newPicks].reverse().find((p) => p.round <= 1);
    const target = myR1 ?? anyR1;
    if (!target) return;
    const cand = nextCareer.draftState.candidates.find((c) => c.id === target.candidateId);
    setRound1Spotlight({
      pick: target,
      school: cand?.school ?? '국내 아마추어',
      grade: cand?.scoutGrade ?? 'S',
      scoutTag: cand?.scoutTag,
      isMyTeam: target.teamId === nextCareer.playerTeamId,
    });
  };

  /** 지명 확정 후에만 호출 — 개막(시즌당 1회) + 새로 확정된 1라운드 지명 시네마틱을 대기열에 추가 */
  const queueDraftCinematics = (prevPickCount: number, nextCareer: CareerSave) => {
    const nds = nextCareer.draftState;
    const items: DraftCinematicQueueItem[] = [];
    const openingKey = getDraftOpeningSeenStorageKey(nextCareer.careerId, nds.season);
    if (prevPickCount === 0 && nds.picks.length > 0 && !readLocalFlag(openingKey)) {
      writeLocalFlag(openingKey, true);
      items.push({
        kind: 'opening',
        key: `opening-${nds.season}`,
        season: nds.season,
        teamCount: nds.draftOrder.length,
        isExpansionMode: Boolean(nds.pickSchedule && nds.pickSchedule.length > 0) || nds.draftOrder.length >= 11,
      });
    }
    for (const data of collectNewDraftCinematicPicks(nextCareer, prevPickCount, { fogOfWarScouting })) {
      items.push({ kind: 'pick', key: data.key, data });
    }
    if (items.length > 0) setCinematicQueue((q) => [...q, ...items]);
  };

  const advanceCinematicQueue = () => setCinematicQueue((q) => q.slice(1));
  const skipAllCinematics = () => setCinematicQueue([]);
  const setDraftCinematicEnabled = (enabled: boolean) => {
    setDraftCinematicDisabled(!enabled);
    writeLocalFlag(DRAFT_CINEMATIC_DISABLED_STORAGE_KEY, !enabled);
    if (!enabled) setCinematicQueue([]);
  };
  const activeCinematic = cinematicQueue[0] ?? null;

  const myTeamPlayers = Object.values(career.players).filter(
    (p) =>
      p.teamId === career.playerTeamId &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보'
  );
  const aiRecommended =
    !ds.completed && Boolean(currentPickingTeam)
      ? getRecommendedDraftCandidates(ds, myTeamPlayers, 3)
      : [];
  const recommendedIds = new Set(aiRecommended.map((r) => r.candidate.id));

  const candidateById = useMemo(() => {
    const map = new Map<number, DraftCandidate>();
    for (const c of ds.candidates) map.set(c.id, c);
    return map;
  }, [ds.candidates]);

  const getPickHandLabel = (pk: DraftPickItem): string => {
    const cand = candidateById.get(pk.candidateId);
    if (cand) return resolveCandidateHandedness(cand).label;
    const role: '투수' | '타자' =
      pk.position === 'SP' || pk.position === 'RP' || pk.position === 'CL' ? '투수' : '타자';
    return resolveCandidateHandedness({
      id: pk.candidateId,
      name: pk.playerName,
      role,
      position: pk.position,
    }).label;
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const availableDraft = ds.candidates
    .filter((c) => {
      if (c.draftedBy) return false;
      if (roleFilter !== '전체' && !c.isTwoWay && c.role !== roleFilter) return false;
      if (originFilter !== '전체' && c.originType !== originFilter) return false;
      const hand = resolveCandidateHandedness(c);
      if (handFilter !== '전체') {
        if (handFilter === '우투' && hand.throws !== 'R') return false;
        if (handFilter === '좌투' && hand.throws !== 'L') return false;
        if (handFilter === '우타' && hand.bats !== 'R') return false;
        if (handFilter === '좌타' && hand.bats !== 'L') return false;
        if (handFilter === '양타' && hand.bats !== 'S') return false;
      }
      if (!normalizedSearch) return true;
      return (
        c.name.toLowerCase().includes(normalizedSearch) ||
        c.school.toLowerCase().includes(normalizedSearch) ||
        c.position.toLowerCase().includes(normalizedSearch) ||
        hand.label.toLowerCase().includes(normalizedSearch) ||
        (c.scoutTag ?? '').toLowerCase().includes(normalizedSearch)
      );
    })
    .sort((a, b) => {
      const aAb = a.scoutAccuracy === '정밀' ? a.ability : (a.scoutedAbility ?? a.ability);
      const aPot = a.scoutAccuracy === '정밀' ? a.potential : (a.scoutedPotential ?? a.potential);
      const bAb = b.scoutAccuracy === '정밀' ? b.ability : (b.scoutedAbility ?? b.ability);
      const bPot = b.scoutAccuracy === '정밀' ? b.potential : (b.scoutedPotential ?? b.potential);
      return bPot * 0.65 + bAb + (b.isTwoWay ? 10 : 0) - (aPot * 0.65 + aAb + (a.isTwoWay ? 10 : 0));
    });
  const rareTwoWayInPool = ds.candidates.filter((c) => c.isTwoWay);

  const myDraftPicks = ds.picks.filter((p) => p.teamId === career.playerTeamId);
  const recentPicks = [...ds.picks].slice(-12).reverse();
  const latestPick = ds.picks.length > 0 ? ds.picks[ds.picks.length - 1] : null;

  const handleStepOne = () => {
    if (isDraftLocked) {
      setNotice(`${draftSchedule.draftClassYear} KBO 신인 드래프트는 ${draftSchedule.formattedDate}(D-${draftSchedule.daysRemaining}일)에 개막됩니다.`);
      return;
    }
    try {
      setNotice(null);
      const prevCount = ds.picks.length;
      const { nextCareer, backupSnapshot } = stepNextDraftPick(career);
      onUpdateCareer(nextCareer, backupSnapshot);
      audioManager.play('rookie_draft');
      triggerRound1EffectIfApplicable(prevCount, nextCareer);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '픽 진행 오류');
    }
  };

  const handleAdvanceToUser = () => {
    if (isDraftLocked) {
      setNotice(`${draftSchedule.draftClassYear} KBO 신인 드래프트는 ${draftSchedule.formattedDate}(D-${draftSchedule.daysRemaining}일)에 개막됩니다.`);
      return;
    }
    try {
      setNotice(null);
      const prevCount = ds.picks.length;
      audioManager.setSimulationMode(true);
      const { nextCareer, backupSnapshot } = advanceDraftUntilUserTurn(career);
      audioManager.setSimulationMode(false);
      onUpdateCareer(nextCareer, backupSnapshot);
      audioManager.play('rookie_draft');
      triggerRound1EffectIfApplicable(prevCount, nextCareer);
    } catch (err) {
      audioManager.setSimulationMode(false);
      setNotice(err instanceof Error ? err.message : '차례 이동 오류');
    }
  };

  const handlePickCandidate = (candId: number) => {
    if (isDraftLocked) {
      setNotice(`${draftSchedule.draftClassYear} KBO 신인 드래프트는 ${draftSchedule.formattedDate}(D-${draftSchedule.daysRemaining}일)에 개막됩니다.`);
      return;
    }
    try {
      setNotice(null);
      const prevCount = ds.picks.length;
      const { nextCareer, backupSnapshot } = pickDraftCandidateForUser(career, candId);
      onUpdateCareer(nextCareer, backupSnapshot);
      audioManager.play('rookie_draft');
      triggerRound1EffectIfApplicable(prevCount, nextCareer);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '드래프트 지명 오류');
    }
  };

  const handleAutoRemaining = () => {
    if (isDraftLocked) {
      setNotice(`${draftSchedule.draftClassYear} KBO 신인 드래프트는 ${draftSchedule.formattedDate}(D-${draftSchedule.daysRemaining}일)에 개막됩니다.`);
      return;
    }
    try {
      setNotice(null);
      const prevCount = ds.picks.length;
      // 자동 지명 중에는 반복적인 효과음을 생략
      audioManager.setSimulationMode(true);
      const { nextCareer, backupSnapshot } = autoCompleteRemainingDraft(career);
      audioManager.setSimulationMode(false);
      onUpdateCareer(nextCareer, backupSnapshot);
      triggerRound1EffectIfApplicable(prevCount, nextCareer);
      setNotice('신인 드래프트 1~11라운드 전체 자동 지명이 완료되었습니다.');
    } catch (err) {
      audioManager.setSimulationMode(false);
      setNotice(err instanceof Error ? err.message : '자동 지명 오류');
    }
  };

  const handleScoutCandidate = (candId: number) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = scoutDraftCandidate(career, candId);
      onUpdateCareer(nextCareer, backupSnapshot);
      const target = nextCareer.draftState.candidates.find((c) => c.id === candId);
      const rangeInfo = target ? getDraftCandidateDisplayRange(nextCareer.careerId, target) : null;
      setNotice(
        `${target?.name ?? '유망주'} 정밀 스카우팅 완료 — 예상 능력 ${rangeInfo?.ovrText ?? '-'}/잠재 ${rangeInfo?.potText ?? '-'}${
          target?.hiddenTrait ? ` · 숨겨진 특성 [${target.hiddenTrait}]` : ''
        } (정확한 수치는 다음 시즌 구단 합류 후 확인됩니다)`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '정밀 스카우팅 오류');
    }
  };

  return (
    <div className="space-y-4">
      {/* DRAFT NIGHT CINEMATIC (개막 · 1라운드 지명) */}
      {activeCinematic?.kind === 'opening' && (
        <DraftOpeningCinematic
          key={activeCinematic.key}
          season={activeCinematic.season}
          teamCount={activeCinematic.teamCount}
          isExpansionMode={activeCinematic.isExpansionMode}
          backgroundUrl={draftCinematicUrls.mainStage}
          onDone={advanceCinematicQueue}
        />
      )}
      {activeCinematic?.kind === 'pick' && (
        <DraftPickCinematic
          key={activeCinematic.key}
          data={activeCinematic.data}
          remainingInQueue={cinematicQueue.length - 1}
          onDone={advanceCinematicQueue}
          onSkipAll={skipAllCinematics}
          onDisable={() => setDraftCinematicEnabled(false)}
        />
      )}
      {/* Cinematic Round 1 Selection Celebration Overlay (#7 & #22 Club Team Colors) */}
      <AnimatePresence>
        {round1Spotlight && (() => {
          const pickTeamId = round1Spotlight.pick.teamId;
          const clubTheme = TEAM_UI_THEMES[pickTeamId];
          const clubInfo = KBO_TEAMS[pickTeamId];
          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.05 : 0.22 }}
              onClick={() => setRound1Spotlight(null)}
              className="fixed inset-0 z-50 bg-slate-950/82 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.div
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  borderColor: clubTheme.primaryDark,
                  backgroundImage: `linear-gradient(145deg, #070b14 0%, ${clubTheme.bannerFrom} 52%, ${clubTheme.bannerTo} 100%)`,
                  boxShadow: `0 24px 64px -12px rgba(${clubTheme.rgbDark}, 0.58), 0 0 0 1px rgba(${clubTheme.rgbDark}, 0.42)`,
                }}
                className="relative w-full max-w-lg rounded-2xl overflow-hidden border-2 text-white"
              >
                {/* Dark readability scrim so white typography passes WCAG AA on all 10 club palettes */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-slate-950/48"
                />

                {/* Top Club Color Signature Bar */}
                <div
                  aria-hidden="true"
                  style={{
                    backgroundImage: `linear-gradient(90deg, ${clubTheme.primaryDark}, ${clubTheme.secondary}, ${clubTheme.primaryDark})`,
                  }}
                  className="relative h-1.5 w-full"
                />

                {/* Club-Colored Radial Stage Glow */}
                <div
                  aria-hidden="true"
                  style={{
                    backgroundImage: `radial-gradient(circle at 18% 28%, rgba(${clubTheme.rgbDark}, 0.42), transparent 62%)`,
                  }}
                  className="pointer-events-none absolute inset-0"
                />

                {/* Animated Club-Colored Spotlight Sweep */}
                {!prefersReducedMotion && (
                  <motion.div
                    aria-hidden="true"
                    initial={{ x: '-120%', opacity: 0.72 }}
                    animate={{ x: '220%', opacity: 0 }}
                    transition={{ duration: 1.15, ease: 'easeOut' }}
                    style={{
                      backgroundImage: `linear-gradient(90deg, transparent, rgba(${clubTheme.rgbDark}, 0.52), rgba(255,255,255,0.28), transparent)`,
                    }}
                    className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12"
                  />
                )}

                <div className="p-6 relative space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      style={{ color: clubTheme.primaryDark }}
                      className="flex items-center gap-2 text-xs font-extrabold tracking-widest uppercase"
                    >
                      <Crown className="w-4 h-4 shrink-0" />
                      <span>
                        {ds.season} KBO DRAFT ·{' '}
                        {round1Spotlight.pick.round === 0
                          ? `PRIORITY PICK #${round1Spotlight.pick.pickInRound}`
                          : `1ST ROUND OVERALL #${round1Spotlight.pick.pickInRound}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRound1Spotlight(null)}
                      className="p-1 rounded text-slate-300 hover:text-white hover:bg-white/10"
                      aria-label="닫기"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-4">
                    <div
                      style={{
                        borderColor: clubTheme.primaryDark,
                        backgroundColor: `rgba(${clubTheme.rgbDark}, 0.18)`,
                        boxShadow: `0 0 24px -4px rgba(${clubTheme.rgbDark}, 0.55)`,
                      }}
                      className="p-2 rounded-xl border-2 shrink-0"
                    >
                      <TeamLogo teamId={pickTeamId} size="lg" />
                    </div>
                    <div className="min-w-0">
                      <div
                        style={{ color: clubTheme.primaryDark }}
                        className="text-xs font-extrabold"
                      >
                        {clubInfo.name}{' '}
                        {round1Spotlight.pick.round === 0
                          ? `창단 특별 우선 지명 (${round1Spotlight.pick.pickNotation})`
                          : `1라운드 ${round1Spotlight.pick.pickInRound}순위 지명`}
                        {round1Spotlight.isMyTeam ? ' · 우리 구단 특급 신인!' : ''}
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white mt-0.5 truncate">
                        {round1Spotlight.pick.playerName}
                      </h2>
                      <div className="text-xs text-slate-200 mt-1 flex flex-wrap items-center gap-2">
                        <span
                          style={{ color: clubTheme.primaryDark }}
                          className="font-mono-stats font-extrabold"
                        >
                          {round1Spotlight.pick.position}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span>{round1Spotlight.school}</span>
                        {round1Spotlight.scoutTag && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-100 font-semibold">{round1Spotlight.scoutTag}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-white/15 font-mono-stats text-center">
                    <div
                      style={{ borderColor: `rgba(${clubTheme.rgbDark}, 0.38)` }}
                      className="p-2.5 rounded-lg bg-slate-950/55 border"
                    >
                      <div className="text-[10px] text-slate-300 font-sans">스카우트 등급</div>
                      <div
                        style={{ color: clubTheme.primaryDark }}
                        className="text-xl font-black mt-0.5"
                      >
                        {round1Spotlight.grade}급
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/55 border border-white/15">
                      <div className="text-[10px] text-slate-300 font-sans">
                        {isPickPendingArrival(round1Spotlight.pick) ? '예상 능력 / 잠재력 (합류 후 확정)' : '현재 능력 / 잠재력'}
                      </div>
                      <div className="text-xl font-black text-white mt-0.5">
                        {isPickFogged(round1Spotlight.pick) ? (() => {
                          const r = getPickRangeDisplay(round1Spotlight.pick);
                          return (
                            <>
                              {r.ovrText}
                              <span className="text-sm text-slate-400">/{r.potText}</span>
                            </>
                          );
                        })() : (
                          <>
                            {round1Spotlight.pick.ability}
                            <span className="text-sm text-slate-400">/{round1Spotlight.pick.potential}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950/55 border border-white/15">
                      <div className="text-[10px] text-slate-300 font-sans">계약금</div>
                      <div className="text-xl font-black text-emerald-300 mt-0.5">
                        {round1Spotlight.pick.signingBonusBillion.toFixed(1)}억
                      </div>
                    </div>
                  </div>

                  {round1Spotlight.isMyTeam && (
                    <div
                      style={{
                        borderColor: `rgba(${clubTheme.rgbDark}, 0.55)`,
                        backgroundColor: `rgba(${clubTheme.rgbDark}, 0.2)`,
                      }}
                      className="text-xs text-white border rounded-lg px-3 py-2 text-center font-semibold"
                    >
                      {clubInfo.shortName} 1라운더 특급 지명 효과 발동 — 팬 기대감 및 선수 초기 인기 보너스 즉시 반영!
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                      <span
                        style={{ backgroundColor: clubTheme.primaryDark }}
                        className="inline-block w-2.5 h-2.5 rounded-full border border-white/40"
                      />
                      <span>{clubInfo.name} 공식 팀 컬러 지명 연출</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRound1Spotlight(null)}
                      style={{
                        backgroundColor: clubTheme.bannerFrom,
                        borderColor: clubTheme.primaryDark,
                      }}
                      className="px-4 py-2 rounded-lg border text-white hover:brightness-110 font-black text-xs cursor-pointer transition"
                    >
                      드래프트 보드로 계속하기
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {notice && (
        <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs font-medium text-amber-800 dark:text-amber-300">
          {notice}
        </div>
      )}

      {/* Official Draft Date Lock & Countdown Banner (Before September 15) */}
      {isDraftLocked && (
        <div className="rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-500/12 via-orange-500/8 to-slate-50 dark:from-amber-500/15 dark:via-orange-500/10 dark:to-slate-900 p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold tracking-wide">
                    공식 개최일 전 지명 잠금
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-mono-stats text-[11px] font-black">
                    D-{draftSchedule.daysRemaining}
                  </span>
                </div>
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  {draftSchedule.draftClassYear} KBO 신인 드래프트 개막 대기 중 ({draftSchedule.formattedDate} 예정)
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  현재 날짜(<span className="font-mono-stats font-bold">{draftSchedule.currentDate}</span>) 기준 공식 신인 드래프트 날짜(매년 9월 15일)에 도달하기 전까지는 픽 진행·직접 지명·자동 지명이 잠겨 있습니다. 날짜가 되면 <strong>신인 드래프트 개막 애니메이션과 함께 자동으로 드래프트 보드로 이동</strong>하며, 개막 전에는 <strong>유망주 정밀 스카우팅 및 지명 순번 확인</strong>을 미리 진행할 수 있습니다.
                </p>
              </div>
            </div>

            <div className="shrink-0 md:text-right space-y-1 bg-white/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 rounded-lg px-3.5 py-2.5">
              <div className="flex items-center md:justify-end gap-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>공식 드래프트 개최일</span>
              </div>
              <div className="font-mono-stats text-base font-black text-slate-900 dark:text-white">
                {draftSchedule.dotDate}
              </div>
              <div className="font-mono-stats text-[11px] font-bold text-amber-700 dark:text-amber-300">
                개막까지 {draftSchedule.daysRemaining}일 남음
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono-stats text-slate-500 dark:text-slate-400">
              <span>드래프트 개막 카운트다운 진행률</span>
              <span className="font-bold text-amber-700 dark:text-amber-300">{draftSchedule.progressPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-300"
                style={{ width: `${draftSchedule.progressPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Top Status & Step-by-Step Controls */}
      <div className="border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {isDraftLocked ? (
              <div className="w-9 h-9 rounded-lg border border-amber-500/40 flex items-center justify-center bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                <Lock className="w-4 h-4" />
              </div>
            ) : currentPickingTeam ? (
              <TeamLogo teamId={currentPickingTeam} size="md" />
            ) : (
              <div className="w-9 h-9 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center bg-white dark:bg-slate-900">
                <Sparkles className="w-4 h-4 text-orange-600" />
              </div>
            )}
            <div>
              <div className="text-xs font-bold text-orange-600 dark:text-orange-400">
                {ds.season} KBO 신인 드래프트 (전 라운드 직접 지명 · 전체 자동 지명 지원 ·{' '}
                {currentScheduleSlot && currentScheduleSlot.kind !== 'REGULAR'
                  ? `${formatDraftRoundFull(ds.currentRound)} (${KBO_TEAMS[currentScheduleSlot.teamId].shortName} 단독 지명)`
                  : `${formatDraftRoundShort(ds.currentRound)} 순서 ${activeRoundOrder.map((t) => KBO_TEAMS[t].shortName).join('→')}`}
                )
              </div>
              <div className="text-sm font-extrabold mt-0.5 flex flex-wrap items-center gap-2">
                {ds.completed ? (
                  <>
                    <span>드래프트 전체 완료 (총 {ds.picks.length}명 지명)</span>
                    {(career.pendingDraftedRookies?.length ?? 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/35 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                        {career.season}시즌 종료 후 구단 정식 합류 예정 ({career.pendingDraftedRookies!.length}명 대기)
                      </span>
                    )}
                  </>
                ) : isDraftLocked ? (
                  <>
                    <span className="text-amber-700 dark:text-amber-300">
                      개막 대기 중 ({draftSchedule.formattedDate} 자동 개막)
                    </span>
                    <span>·</span>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      사전 스카우팅 및 1~11라운드 지명 순번·트레이드 현황 열람 모드
                    </span>
                  </>
                ) : currentPickingTeam ? (
                  <>
                    <span className="font-mono-stats">
                      {currentScheduleSlot
                        ? `${currentScheduleSlot.pickNotation} (전체 #${overallPickNo} / ${totalDraftPicksCount})`
                        : `${ds.currentRound}R ${ds.currentPickInRound}순위 (전체 #${overallPickNo} / ${totalDraftPicksCount})`}
                    </span>
                    <span>·</span>
                    <span className={isUserTurn ? 'text-emerald-700 dark:text-emerald-400' : ''}>
                      {KBO_TEAMS[currentPickingTeam].name} {isUserTurn ? '지명 차례 (직접 선택)' : '지명 대기'}
                    </span>
                    {(() => {
                      if (currentScheduleSlot && currentScheduleSlot.kind !== 'REGULAR') {
                        return (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                            {currentScheduleSlot.kind === 'PRIORITY' ? '신생 구단 특별 우선 지명권' : '창단 첫 해 추가 특별 지명권'}
                          </span>
                        );
                      }
                      const origTid = activeRoundOrder[ds.currentPickInRound - 1];
                      const prov = ds.pickProvenance?.find(
                        (pr) => pr.round === ds.currentRound && pr.originalTeamId === origTid
                      );
                      if (!prov) return null;
                      const isTraded = prov.ownerTeamId !== prov.originalTeamId;
                      return isTraded ? (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                          트레이드 획득 ({KBO_TEAMS[prov.originalTeamId].shortName}→{KBO_TEAMS[prov.ownerTeamId].shortName})
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-semibold">
                          원래 구단 지명권
                        </span>
                      );
                    })()}
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isDraftLocked ? (
              <div className="px-3.5 py-2 text-xs font-bold rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 flex items-center gap-1.5 cursor-not-allowed select-none">
                <Lock className="w-3.5 h-3.5" />
                <span>개막일({draftSchedule.dotDate})부터 지명 가능 · D-{draftSchedule.daysRemaining}</span>
              </div>
            ) : (
              <>
                {isManualRounds && !isUserTurn && (
                  <>
                    <button
                      type="button"
                      onClick={handleStepOne}
                      className="px-3 py-2 text-xs font-bold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                    >
                      <StepForward className="w-3.5 h-3.5" />
                      <span>다음 1픽 진행</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAdvanceToUser}
                      className="px-3.5 py-2 text-xs font-bold rounded bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>내 구단 차례까지 진행</span>
                    </button>
                  </>
                )}
                {!ds.completed && (
                  <button
                    type="button"
                    onClick={handleAutoRemaining}
                    className="px-3 py-2 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>
                      {ds.picks.length === 0
                        ? `전체 자동 지명 (${totalDraftPicksCount}픽)`
                        : ds.currentRound >= 5 && ds.currentRound <= 11
                        ? `${ds.currentRound}~11R 자동 지명 완료`
                        : '잔여 전체 자동 지명 완료'}
                    </span>
                  </button>
                )}
              </>
            )}
            {ds.completed && onCompletedAction}
            <button
              type="button"
              onClick={() => setDraftCinematicEnabled(draftCinematicDisabled)}
              aria-pressed={!draftCinematicDisabled}
              title="1라운드 지명 생중계 연출 (건너뛰기는 시각 효과만 생략하며 지명 결과에는 영향 없음)"
              className={`px-3 py-2 text-xs font-semibold rounded border flex items-center gap-1.5 ${
                draftCinematicDisabled
                  ? 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900'
                  : 'border-amber-500/50 text-amber-700 dark:text-amber-300 bg-amber-500/10'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>1라운드 연출 {draftCinematicDisabled ? '꺼짐' : '켜짐'}</span>
            </button>
          </div>
        </div>

        {/* Competitive Balance Tax 3-Year Exceed Round 1 Penalty Notice */}
        {ds.round1PenaltyNotes && ds.round1PenaltyNotes.length > 0 && (
          <div className="p-2.5 rounded border border-rose-500/40 bg-rose-500/10 text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
            경쟁균형세 3년 연속 초과 제재 적용(1라운드 한정):{' '}
            {ds.round1PenaltyNotes
              .map(
                (n) =>
                  `${KBO_TEAMS[n.teamId].shortName} (${n.fromPick}순위 → ${n.toPick}순위 · 9단계 하락)`
              )
              .join(' · ')}
          </div>
        )}

        {/* Multi-Round (1~11R) & Next-Year Draft Order + Traded Picks Explorer */}
        {(() => {
          const isPreview = orderViewMode === 'NEXT_PREVIEW';
          const displaySeason = isPreview ? nextYearPreview.season : ds.season;
          const getOrderForRound = (r: number): TeamId[] => {
            if (isPreview) return nextYearPreview.baseOrder;
            return r === 1 && ds.round1DraftOrder && ds.round1DraftOrder.length === ds.draftOrder.length
              ? ds.round1DraftOrder
              : ds.draftOrder;
          };
          const activeProvenance: DraftPickProvenance[] = isPreview
            ? nextYearPreview.provenance
            : ds.pickProvenance && ds.pickProvenance.length > 0
            ? ds.pickProvenance
            : Array.from({ length: 11 }, (_, idx) => idx + 1).flatMap((r) => {
                const ord = getOrderForRound(r);
                return ord.map((origTid) => {
                  const traded = (career.tradedDraftPicks ?? []).find(
                    (t) =>
                      t.round === r &&
                      t.originalTeamId === origTid &&
                      (t.targetDraftSeason === undefined || t.targetDraftSeason === ds.season)
                  );
                  return {
                    round: r,
                    originalTeamId: origTid,
                    ownerTeamId: traded ? traded.ownerTeamId : origTid,
                    acquiredViaTradeNote: traded?.acquiredViaTradeNote,
                    acquiredDate: traded?.acquiredDate,
                    targetDraftSeason: ds.season,
                  };
                });
              });

          const tradedSlotsAllRounds = activeProvenance.filter(
            (pr) => pr.ownerTeamId !== pr.originalTeamId
          );
          const tradedCountByRound = new Map<number, number>();
          for (const tr of tradedSlotsAllRounds) {
            tradedCountByRound.set(tr.round, (tradedCountByRound.get(tr.round) ?? 0) + 1);
          }

          const prioritySlots = !isPreview
            ? (ds.pickSchedule ?? []).filter((s) => s.kind === 'PRIORITY')
            : [];
          const extraSlots = !isPreview
            ? (ds.pickSchedule ?? []).filter((s) => s.kind === 'EXTRA_SPECIAL')
            : [];
          const viewRoundNum =
            typeof selectedOrderRound === 'number'
              ? Math.max(1, Math.min(11, selectedOrderRound))
              : null;
          const matrixTeamCount = Math.max(10, getOrderForRound(1).length);

          return (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              {/* Header: Current vs Next-Year Toggle + Traded Picks Count */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOrderViewMode('CURRENT')}
                    className={`px-2.5 py-1 rounded font-bold border transition-colors cursor-pointer ${
                      !isPreview
                        ? 'team-accent-btn border-transparent'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {ds.season} 드래프트 순번{ds.completed ? ' (완료)' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderViewMode('NEXT_PREVIEW')}
                    className={`px-2.5 py-1 rounded font-bold border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                      isPreview
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-indigo-400/50 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>차기 {nextYearPreview.season} 드래프트 예상 순번</span>
                  </button>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isPreview
                      ? nextYearPreview.orderSourceLabel
                      : `${ds.season} 신인 드래프트 전체 순번 (${matrixTeamCount}구단${prioritySlots.length > 0 ? ` · 우선 ${prioritySlots.length}` : ''}${extraSlots.length > 0 ? ` · 추가특별 ${extraSlots.length}` : ''})`}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold font-mono-stats ${
                      tradedSlotsAllRounds.length > 0
                        ? 'bg-indigo-500/15 border border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>지명권 트레이드 {tradedSlotsAllRounds.length}건</span>
                  </span>
                </div>
              </div>

              {/* Round Selector Pills (Priority / 1R / Extra / 2R..11R + Full Matrix) */}
              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                {prioritySlots.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedOrderRound('PRIORITY')}
                    className={`px-2 py-1 rounded font-bold border transition-colors cursor-pointer ${
                      selectedOrderRound === 'PRIORITY'
                        ? 'bg-amber-600 text-white border-transparent'
                        : !ds.completed && ds.currentRound === 0
                        ? 'border-orange-500 bg-orange-500/15 text-orange-700 dark:text-orange-300'
                        : 'border-amber-400/50 bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20'
                    }`}
                  >
                    우선({prioritySlots.length})
                  </button>
                )}
                {Array.from({ length: 11 }, (_, idx) => idx + 1).map((r) => {
                  const tradedCnt = tradedCountByRound.get(r) ?? 0;
                  const isActive = selectedOrderRound === r;
                  const isLiveCurrent = !isPreview && !ds.completed && r === ds.currentRound;
                  return (
                    <React.Fragment key={`round-tab-${r}`}>
                      <button
                        type="button"
                        onClick={() => setSelectedOrderRound(r)}
                        className={`px-2 py-1 rounded font-mono-stats font-bold border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                          isActive
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                            : isLiveCurrent
                            ? 'border-orange-500 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                            : tradedCnt > 0
                            ? 'border-indigo-400/60 bg-indigo-50/60 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 hover:border-indigo-500'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{r}R</span>
                        {tradedCnt > 0 && (
                          <span className="px-1 rounded text-[9px] font-black bg-indigo-600 text-white">
                            거래{tradedCnt}
                          </span>
                        )}
                      </button>
                      {r === 1 && extraSlots.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedOrderRound('EXTRA')}
                          className={`px-2 py-1 rounded font-bold border transition-colors cursor-pointer ${
                            selectedOrderRound === 'EXTRA'
                              ? 'bg-amber-600 text-white border-transparent'
                              : !ds.completed && ds.currentRound === 101
                              ? 'border-orange-500 bg-orange-500/15 text-orange-700 dark:text-orange-300'
                              : 'border-amber-400/50 bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20'
                          }`}
                        >
                          특별({extraSlots.length})
                        </button>
                      )}
                    </React.Fragment>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSelectedOrderRound('ALL')}
                  className={`ml-auto px-2.5 py-1 rounded font-bold border transition-colors cursor-pointer inline-flex items-center gap-1 ${
                    selectedOrderRound === 'ALL'
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  <span>전체 1~11R 표</span>
                </button>
              </div>

              {/* Priority / Extra Special Slots Grid */}
              {selectedOrderRound === 'PRIORITY' || selectedOrderRound === 'EXTRA' ? (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                  {(selectedOrderRound === 'PRIORITY' ? prioritySlots : extraSlots).map((slot) => {
                    const existingPick = ds.picks.find(
                      (pk) => pk.round === slot.round && pk.pickInRound === slot.pickInRound
                    );
                    const isCurrent =
                      !ds.completed &&
                      !isDraftLocked &&
                      currentScheduleSlot?.slotIndex === slot.slotIndex;
                    return (
                      <div
                        key={`sp-slot-${slot.slotIndex}`}
                        className={`px-2.5 py-2 rounded-lg border text-center font-mono-stats ${
                          isCurrent
                            ? 'border-orange-600 bg-orange-600/15 font-extrabold text-orange-700 dark:text-orange-300 shadow-sm'
                            : existingPick
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : 'border-amber-500/40 bg-amber-500/5'
                        }`}
                      >
                        <div className="text-[10px] text-amber-700 dark:text-amber-300 font-bold">
                          {slot.pickNotation} (전체 #{slot.slotIndex})
                        </div>
                        <div className="font-sans font-extrabold text-slate-900 dark:text-white mt-0.5">
                          {KBO_TEAMS[slot.teamId].shortName}
                        </div>
                        <div className="text-[10px] font-sans text-slate-600 dark:text-slate-300 truncate mt-0.5">
                          {existingPick ? `${existingPick.playerName} (${existingPick.position})` : '지명 대기'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : viewRoundNum !== null ? (
                /* Single-Round 10- or 11-Team Order Grid */
                <div
                  className={`grid gap-1.5 text-[11px] ${
                    getOrderForRound(viewRoundNum).length === 11
                      ? 'grid-cols-4 sm:grid-cols-6 lg:grid-cols-11'
                      : 'grid-cols-5 sm:grid-cols-10'
                  }`}
                >
                  {getOrderForRound(viewRoundNum).map((origTid, idx) => {
                    const roundOrderLen = getOrderForRound(viewRoundNum).length;
                    const slotNum = idx + 1;
                    const matchedSchedSlot = !isPreview
                      ? (ds.pickSchedule ?? []).find(
                          (s) => s.kind === 'REGULAR' && s.round === viewRoundNum && s.pickInRound === slotNum
                        )
                      : undefined;
                    const overallNo =
                      matchedSchedSlot?.slotIndex ?? (viewRoundNum - 1) * roundOrderLen + slotNum;
                    const prov = activeProvenance.find(
                      (pr) => pr.round === viewRoundNum && pr.originalTeamId === origTid
                    );
                    const ownerTid = prov?.ownerTeamId ?? origTid;
                    const isTraded = Boolean(prov && prov.ownerTeamId !== prov.originalTeamId);
                    const existingPick = !isPreview
                      ? ds.picks.find(
                          (pk) => pk.round === viewRoundNum && pk.pickInRound === slotNum
                        )
                      : undefined;
                    const isCurrent =
                      !isPreview &&
                      !ds.completed &&
                      !isDraftLocked &&
                      viewRoundNum === ds.currentRound &&
                      slotNum === ds.currentPickInRound;
                    const isDone = Boolean(existingPick);
                    const isMine = ownerTid === career.playerTeamId;
                    const hasR1Penalty =
                      !isPreview &&
                      viewRoundNum === 1 &&
                      Boolean(ds.round1PenaltyNotes?.some((n) => n.teamId === origTid));
                    return (
                      <motion.div
                        key={`${displaySeason}-r${viewRoundNum}-${ownerTid}-${slotNum}`}
                        title={
                          isTraded && prov
                            ? `${displaySeason} ${viewRoundNum}R #${slotNum} (전체 #${overallNo}): ${KBO_TEAMS[prov.originalTeamId].shortName} 원래 지명권 → 트레이드로 ${KBO_TEAMS[prov.ownerTeamId].shortName} 획득${prov.acquiredDate ? ` (${prov.acquiredDate})` : ''}`
                            : `${displaySeason} ${viewRoundNum}R #${slotNum} (전체 #${overallNo}): ${KBO_TEAMS[ownerTid].shortName} 원래 구단 지명권`
                        }
                        animate={
                          isCurrent && !prefersReducedMotion ? { scale: [1, 1.05, 1] } : { scale: 1 }
                        }
                        transition={{ duration: 0.3 }}
                        className={`px-1.5 py-1.5 rounded border text-center font-mono-stats ${
                          isCurrent
                            ? 'border-orange-600 bg-orange-600/15 font-extrabold text-orange-700 dark:text-orange-300 shadow-sm'
                            : isTraded
                            ? 'border-indigo-500/70 bg-indigo-500/10 font-bold text-indigo-700 dark:text-indigo-300'
                            : hasR1Penalty
                            ? 'border-rose-500/60 bg-rose-500/10 font-bold text-rose-700 dark:text-rose-300'
                            : isMine
                            ? 'border-emerald-500/60 bg-emerald-500/10 font-bold'
                            : isDone
                            ? 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 opacity-80'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {viewRoundNum}R #{slotNum}
                        </div>
                        <div className="font-sans font-extrabold truncate text-slate-900 dark:text-white">
                          {KBO_TEAMS[ownerTid].shortName}
                          {hasR1Penalty ? '↓' : ''}
                        </div>
                        {isTraded && prov && (
                          <div className="text-[9px] font-sans font-bold text-indigo-600 dark:text-indigo-300 truncate">
                            ←{KBO_TEAMS[prov.originalTeamId].shortName}
                          </div>
                        )}
                        {existingPick && (
                          <div className="text-[9px] font-sans text-slate-600 dark:text-slate-300 truncate mt-0.5">
                            {existingPick.playerName}
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              ) : (
                /* Full 1~11 Round Matrix Table (10 or 11 clubs dynamic) */
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                  <table className="w-full text-[11px] text-center border-collapse">
                    <thead className="bg-slate-100/90 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-1.5 px-2 text-left font-bold sticky left-0 bg-slate-100/95 dark:bg-slate-800/95">
                          라운드
                        </th>
                        {Array.from({ length: matrixTeamCount }, (_, idx) => (
                          <th key={`hdr-${idx}`} className="py-1.5 px-1.5 font-mono-stats font-bold">
                            #{idx + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {Array.from({ length: 11 }, (_, idx) => idx + 1).map((r) => {
                        const rowOrder = getOrderForRound(r);
                        return (
                          <tr
                            key={`mat-r-${r}`}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
                          >
                            <td className="py-1.5 px-2 text-left font-mono-stats font-extrabold text-slate-700 dark:text-slate-200 sticky left-0 bg-white dark:bg-slate-900 whitespace-nowrap">
                              {r}R
                              {(tradedCountByRound.get(r) ?? 0) > 0 && (
                                <span className="ml-1 px-1 rounded bg-indigo-600 text-white text-[9px]">
                                  {tradedCountByRound.get(r)}
                                </span>
                              )}
                            </td>
                            {rowOrder.map((origTid, slotIdx) => {
                              const slotNum = slotIdx + 1;
                              const prov = activeProvenance.find(
                                (pr) => pr.round === r && pr.originalTeamId === origTid
                              );
                              const ownerTid = prov?.ownerTeamId ?? origTid;
                              const isTraded = Boolean(
                                prov && prov.ownerTeamId !== prov.originalTeamId
                              );
                              const isMine = ownerTid === career.playerTeamId;
                              const existingPick = !isPreview
                                ? ds.picks.find(
                                    (pk) => pk.round === r && pk.pickInRound === slotNum
                                  )
                                : undefined;
                              return (
                                <td
                                  key={`mat-r${r}-s${slotNum}`}
                                  title={
                                    isTraded && prov
                                      ? `${r}R #${slotNum}: ${KBO_TEAMS[prov.originalTeamId].shortName}→${KBO_TEAMS[prov.ownerTeamId].shortName} 트레이드${prov.acquiredDate ? ` (${prov.acquiredDate})` : ''}`
                                      : `${r}R #${slotNum}: ${KBO_TEAMS[ownerTid].shortName} 원래 지명권`
                                  }
                                  className={`py-1 px-1 whitespace-nowrap ${
                                    isTraded
                                      ? 'bg-indigo-500/12 text-indigo-800 dark:text-indigo-200 font-bold'
                                      : isMine
                                      ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-bold'
                                      : 'text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <div>{KBO_TEAMS[ownerTid].shortName}</div>
                                  {isTraded && prov && (
                                    <div className="text-[9px] text-indigo-600 dark:text-indigo-300">
                                      ←{KBO_TEAMS[prov.originalTeamId].shortName}
                                    </div>
                                  )}
                                  {existingPick && (
                                    <div className="text-[9px] text-slate-500 dark:text-slate-400 truncate max-w-[68px] mx-auto">
                                      {existingPick.playerName}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Traded Draft Picks Summary Bar */}
              <div className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 px-3 py-2 text-[11px]">
                {tradedSlotsAllRounds.length === 0 ? (
                  <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {displaySeason} KBO 신인 드래프트에 반영된 지명권 트레이드 내역이 아직 없습니다. 구단 간 지명권 트레이드 체결 시 해당 라운드 순번과 출처가 즉시 표시됩니다.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>
                        {displaySeason} 드래프트 지명권 트레이드 현황 ({tradedSlotsAllRounds.length}건)
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {tradedSlotsAllRounds
                        .sort((a, b) => a.round - b.round)
                        .map((tr) => {
                          const ord = getOrderForRound(tr.round);
                          const slotNo = ord.indexOf(tr.originalTeamId) + 1;
                          const involvesMine =
                            tr.ownerTeamId === career.playerTeamId ||
                            tr.originalTeamId === career.playerTeamId;
                          return (
                            <button
                              key={`tr-chip-${tr.round}-${tr.originalTeamId}`}
                              type="button"
                              onClick={() => setSelectedOrderRound(tr.round)}
                              className={`px-2 py-1 rounded border text-[11px] font-mono-stats inline-flex items-center gap-1 cursor-pointer ${
                                involvesMine
                                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-bold'
                                  : 'border-indigo-400/50 bg-indigo-500/10 text-indigo-800 dark:text-indigo-200 font-semibold'
                              }`}
                            >
                              <span>
                                {tr.round}R{slotNo > 0 ? ` #${slotNo}` : ''}
                              </span>
                              <span className="font-sans">
                                {KBO_TEAMS[tr.originalTeamId].shortName} →{' '}
                                <strong>{KBO_TEAMS[tr.ownerTeamId].shortName}</strong>
                              </span>
                              {tr.acquiredDate && (
                                <span className="text-[10px] opacity-75">({tr.acquiredDate})</span>
                              )}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Animated Draft Pick Announcement Banner (PICK IS IN — Club Colored for 1R) */}
      <AnimatePresence mode="wait">
        {latestPick && (() => {
          const latestTheme = TEAM_UI_THEMES[latestPick.teamId];
          const isR1Banner = latestPick.round === 1;
          return (
            <motion.div
              key={`pick-banner-${latestPick.round}-${latestPick.pickInRound}-${latestPick.candidateId}`}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              style={
                isR1Banner
                  ? {
                      borderColor: latestTheme.primaryLight,
                      backgroundImage: `linear-gradient(90deg, rgba(${latestTheme.rgbLight}, 0.16), rgba(${latestTheme.rgbLight}, 0.05), transparent)`,
                    }
                  : undefined
              }
              className={`p-3.5 rounded-md border flex flex-wrap items-center justify-between gap-3 ${
                isR1Banner
                  ? 'border-2'
                  : latestPick.teamId === career.playerTeamId
                  ? 'border-orange-500 bg-gradient-to-r from-orange-500/15 via-amber-500/10 to-transparent'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <TeamLogo teamId={latestPick.teamId} size="sm" />
                <div className="min-w-0">
                  <div
                    style={isR1Banner ? { color: latestTheme.primaryLight } : undefined}
                    className={`text-[10px] font-extrabold tracking-wider uppercase flex items-center gap-1.5 ${
                      isR1Banner ? '' : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {isR1Banner && <Crown className="w-3 h-3" />}
                    <span>
                      {latestPick.round === 0
                        ? 'PRIORITY PICK IS IN'
                        : latestPick.round === 101
                        ? 'EXPANSION SPECIAL PICK'
                        : isR1Banner
                        ? '1ST ROUND PICK IS IN'
                        : 'PICK IS IN'}{' '}
                      · {latestPick.pickNotation} (전체 #{ds.picks.length})
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {KBO_TEAMS[latestPick.teamId].shortName} 지명 — {latestPick.playerName} ({latestPick.position} ·{' '}
                    {getPickHandLabel(latestPick)})
                  </div>
                </div>
              </div>
              <div className="text-xs font-mono-stats font-bold text-slate-600 dark:text-slate-300 shrink-0">
                {isPickFogged(latestPick) ? (() => {
                  const r = getPickRangeDisplay(latestPick);
                  return <>예상 능력 {r.ovrText} / 잠재 {r.potText}</>;
                })() : (
                  <>능력 {latestPick.ability} / 잠재 {latestPick.potential}</>
                )}{' '}
                · 계약금 {latestPick.signingBonusBillion.toFixed(1)}억
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* AI Scout Recommended Picks TOP 3 */}
      {aiRecommended.length > 0 && (
        <div className="border border-orange-500/40 bg-orange-500/5 rounded-md p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-orange-700 dark:text-orange-300">
              <Award className="w-4 h-4" />
              <span>
                스카우트 팀 니즈 맞춤 추천 선수 TOP 3 ({formatDraftRoundShort(ds.currentRound)} · {KBO_TEAMS[career.playerTeamId].shortName})
              </span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isDraftLocked
                ? `개막일(${draftSchedule.dotDate} · D-${draftSchedule.daysRemaining}) 이후 지명 가능`
                : isUserTurn
                ? '현재 우리 구단 지명 차례 — 즉시 지명 가능'
                : '내 구단 차례 도달 시 즉시 지명 가능'}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {aiRecommended.map((rec, idx) => {
              const c = rec.candidate;
              const grade = c.scoutGrade ?? 'A';
              return (
                <div
                  key={c.id}
                  className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-orange-600 text-white font-mono-stats">
                          추천 #{idx + 1}
                        </span>
                        <span className="text-xs font-extrabold truncate">{c.name}</span>
                        {c.isTwoWay && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[10px] font-extrabold shrink-0">
                            투타겸업
                          </span>
                        )}
                        <span className="text-[11px] font-mono-stats text-slate-500">
                          {c.isTwoWay && c.twoWaySecondaryPosition
                            ? `${c.position}/${c.twoWaySecondaryPosition}`
                            : c.position}
                        </span>
                        {(() => {
                          const hand = resolveCandidateHandedness(c);
                          return (
                            <span
                              className={`px-1 py-0.5 rounded border text-[10px] font-bold shrink-0 ${getHandednessBadgeClass(hand)}`}
                            >
                              {hand.label}
                            </span>
                          );
                        })()}
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold font-mono-stats ${GRADE_STYLE[grade]}`}
                      >
                        {grade}급
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {c.age}세 · {c.originType} · {c.school}
                      {c.isOverseasReturnee ? ' · 해외파 복귀' : ''}
                      {c.scoutTag ? ` · ${c.scoutTag}` : ''}
                    </div>
                    <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {rec.reason}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    {(() => {
                      const recRange = getDraftCandidateDisplayRange(career.careerId, c);
                      return (
                        <span className="font-mono-stats font-bold">
                          예상 {recRange.ovrText}/{recRange.potText} · 계약금 {c.signingBonusBillion.toFixed(1)}억
                        </span>
                      );
                    })()}
                    <button
                      type="button"
                      disabled={!isUserTurn || isDraftLocked}
                      onClick={() => handlePickCandidate(c.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                        isUserTurn && !isDraftLocked
                          ? 'bg-orange-600 hover:bg-orange-700 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {isDraftLocked ? '개막 대기' : isUserTurn ? '즉시 지명' : '대기'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Rare Two-Way Prospect Alert Banner */}
      {rareTwoWayInPool.length > 0 && (
        <div className="p-3 rounded-md border border-violet-500/50 bg-gradient-to-r from-violet-500/15 via-fuchsia-500/10 to-amber-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-extrabold text-violet-800 dark:text-violet-200">
            <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-300 shrink-0" />
            <span>
              극희귀 투타겸업(이도류) 신인 등장! —{' '}
              {rareTwoWayInPool
                .map(
                  (tw) =>
                    `${tw.name} (${tw.school} · ${tw.position}/${tw.twoWaySecondaryPosition ?? 'RF'} · ${resolveCandidateHandedness(tw).label}${
                      tw.draftedBy ? ` · ${KBO_TEAMS[tw.draftedBy].shortName} 지명 완료` : ' · 지명 가능'
                    })`
                )
                .join(', ')}
            </span>
          </div>
          <span className="text-[11px] font-bold text-violet-700 dark:text-violet-300">
            세대 초월 희귀 확률 유망주
          </span>
        </div>
      )}

      {/* Draft Pool + Live Pick Ticker */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Candidate Pool */}
        <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold">
              지명 가능 신인 풀 ({availableDraft.length}명)
              {isUserTurn && (
                <span className="ml-2 text-emerald-700 dark:text-emerald-400">
                  — {KBO_TEAMS[career.playerTeamId].shortName}{' '}
                  {currentScheduleSlot ? currentScheduleSlot.pickNotation : `${ds.currentRound}라운드`} 차례: 아래에서 선수를 지명하세요
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="이름·학교·포지션·투타 검색"
                className="w-36 sm:w-44 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
              />
              <select
                value={handFilter}
                onChange={(e) =>
                  setHandFilter(e.target.value as '전체' | '우투' | '좌투' | '우타' | '좌타' | '양타')
                }
                aria-label="주 사용손(투타) 필터"
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="전체">투타 전체</option>
                <option value="우투">우투</option>
                <option value="좌투">좌투</option>
                <option value="우타">우타</option>
                <option value="좌타">좌타</option>
                <option value="양타">양타</option>
              </select>
              <div className="flex items-center gap-1">
                {(['전체', '투수', '타자'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setRoleFilter(f)}
                    className={`px-2 py-1 rounded border font-semibold ${
                      roleFilter === f
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {(['전체', '고졸', '대학', '독립리그'] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setOriginFilter(o)}
                    className={`px-2 py-1 rounded border font-semibold ${
                      originFilter === o
                        ? 'bg-orange-600 text-white border-transparent'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {ds.completed ? (
            <div className="p-4 text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded">
              1~11라운드 전체 드래프트 지명이 완료되었습니다 (총 {ds.picks.length}명 지명).
            </div>
          ) : (
            <div className="overflow-x-auto max-h-96 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">선수 / 스카우트 태그</th>
                    <th className="py-2 px-2">등급</th>
                    <th className="py-2 px-2">나이 · 출신</th>
                    <th className="py-2 px-2">포지션 · 투타</th>
                    <th className="py-2 px-2 text-right">추정 능력/잠재</th>
                    <th className="py-2 px-2 text-right">계약금</th>
                    <th className="py-2 px-3 text-right">스카우팅 · 지명</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(showAllCandidates ? availableDraft : availableDraft.slice(0, 60)).map((c) => {
                    const grade = c.scoutGrade ?? 'B';
                    const isRec = recommendedIds.has(c.id);
                    const acc = c.scoutAccuracy ?? (c.id <= 10 ? '보통' : '미확인');
                    const isExact = acc === '정밀';
                    const rangeDisp = getDraftCandidateDisplayRange(career.careerId, c);
                    return (
                      <tr
                        key={c.id}
                        title={c.amateurSummary}
                        className={
                          isRec
                            ? 'bg-orange-500/5 hover:bg-orange-500/10'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }
                      >
                        <td className="py-1.5 px-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold">{c.name}</span>
                            {c.isTwoWay && (
                              <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[10px] font-extrabold">
                                투타겸업
                              </span>
                            )}
                            {c.topProspectBadge && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                                {c.topProspectBadge}
                              </span>
                            )}
                            {c.invitedToDraftCeremony && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                                현장 초청
                              </span>
                            )}
                            {isRec && (
                              <span className="px-1 py-0.5 rounded bg-orange-600 text-white text-[10px] font-bold">
                                추천
                              </span>
                            )}
                            {c.isOverseasReturnee && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold">
                                해외파 복귀
                              </span>
                            )}
                            {c.scoutTag && (
                              <span className="px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-300">
                                {c.scoutTag}
                              </span>
                            )}
                            {isExact && c.hiddenTrait && (
                              <span className="px-1.5 py-0.5 rounded border border-emerald-500/50 bg-emerald-500/10 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                특성: {c.hiddenTrait}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[260px]">
                            {c.permanentId ? `${c.permanentId} · ` : ''}
                            {c.amateurSummary}
                          </div>
                        </td>
                        <td className="py-1.5 px-2">
                          <span
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-extrabold font-mono-stats ${GRADE_STYLE[grade]}`}
                          >
                            {grade}
                          </span>
                        </td>
                        <td className="py-1.5 px-2 text-slate-500">
                          <span className="font-mono-stats font-semibold text-slate-700 dark:text-slate-300">
                            {c.age}세
                          </span>{' '}
                          · {c.originType} · {c.school}
                        </td>
                        <td className="py-1.5 px-2 whitespace-nowrap">
                          {(() => {
                            const hand = resolveCandidateHandedness(c);
                            return (
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono-stats font-bold text-slate-800 dark:text-slate-200">
                                  {c.isTwoWay && c.twoWaySecondaryPosition
                                    ? `${c.position}/${c.twoWaySecondaryPosition}`
                                    : c.position}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getHandednessBadgeClass(hand)}`}
                                >
                                  {hand.label}
                                </span>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-stats font-semibold">
                          <div>
                            {rangeDisp.ovrText}/{rangeDisp.potText}
                          </div>
                          <div
                            className={`text-[10px] font-sans ${
                              isExact
                                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                : c.id > 30
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {rangeDisp.tierNote}
                          </div>
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-stats">
                          {c.signingBonusBillion.toFixed(1)}억
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!isExact && (
                              <button
                                type="button"
                                onClick={() => handleScoutCandidate(c.id)}
                                title="0.4억 투입해 예상 능력/잠재 오차 축소 및 숨겨진 특성 정밀 스카우팅 (정확한 수치는 다음 시즌 합류 후 공개)"
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Search className="w-3 h-3" />
                                <span>스카우트</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!isUserTurn || isDraftLocked}
                              onClick={() => handlePickCandidate(c.id)}
                              className={`px-2.5 py-1 rounded font-semibold ${
                                isUserTurn && !isDraftLocked
                                  ? 'bg-orange-600 hover:bg-orange-700 text-white'
                                  : 'border border-slate-200 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              {isDraftLocked ? '개막 대기' : isUserTurn ? '지명' : '대기'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {availableDraft.length > 60 && (
                <div className="p-2 text-center border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
                  <button
                    type="button"
                    onClick={() => setShowAllCandidates((v) => !v)}
                    className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {showAllCandidates
                      ? '상위 60명만 보기'
                      : `나머지 ${availableDraft.length - 60}명 포함 전체 보기 (${availableDraft.length}명)`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Pick Feed & My Team Picks */}
        <div className="space-y-3">
          <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
            <div className="text-xs font-bold">실시간 전체 구단 지명 현황 (최근 12픽)</div>
            {recentPicks.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">
                아직 지명이 시작되지 않았습니다.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto text-xs">
                {recentPicks.map((pk) => (
                  <div
                    key={`${pk.round}-${pk.pickInRound}-${pk.candidateId}`}
                    className={`py-1.5 flex items-center justify-between gap-2 ${
                      pk.teamId === career.playerTeamId ? 'font-bold text-orange-700 dark:text-orange-300' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-mono-stats min-w-11 shrink-0 ${
                          pk.round <= 1 || pk.round === 101
                            ? 'text-amber-600 dark:text-amber-400 font-extrabold'
                            : 'text-slate-400'
                        }`}
                      >
                        {pk.pickNotation}
                      </span>
                      <TeamLogo teamId={pk.teamId} size="xs" />
                      <span className="truncate">{pk.playerName}</span>
                      {pk.originalTeamId && pk.originalTeamId !== pk.teamId && (
                        <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-300 shrink-0">
                          (트레이드←{KBO_TEAMS[pk.originalTeamId].shortName})
                        </span>
                      )}
                    </div>
                    <span className="font-mono-stats text-slate-500 shrink-0">
                      {pk.position} · {getPickHandLabel(pk)}{' '}
                      {isPickFogged(pk) ? (() => {
                        const r = getPickRangeDisplay(pk);
                        return `${r.ovrText}/${r.potText}`;
                      })() : `${pk.ability}/${pk.potential}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-bold">
                {KBO_TEAMS[career.playerTeamId].name} 지명 신인 ({myDraftPicks.length}명)
              </div>
              {(() => {
                const myPendingCount = (career.pendingDraftedRookies ?? []).filter(
                  (e) => e.player.teamId === career.playerTeamId
                ).length;
                if (myPendingCount <= 0) return null;
                return (
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                    {career.season}시즌 종료 후 합류 예정 ({myPendingCount}명)
                  </span>
                );
              })()}
            </div>
            {myDraftPicks.length === 0 ? (
              <div className="text-xs text-slate-500">아직 지명한 신인이 없습니다.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto text-xs font-mono-stats">
                {myDraftPicks.map((pk) => (
                  <div key={pk.candidateId} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="truncate">
                      <strong className="text-orange-600 dark:text-orange-400">{pk.pickNotation}</strong>{' '}
                      <span className="font-sans font-semibold">{pk.playerName}</span> ({pk.position} ·{' '}
                      <span className="font-sans">{getPickHandLabel(pk)}</span>)
                      {pk.originalTeamId && pk.originalTeamId !== pk.teamId ? (
                        <span className="ml-1 font-sans text-[10px] text-indigo-600 dark:text-indigo-300 font-bold">
                          [{KBO_TEAMS[pk.originalTeamId].shortName} 지명권 트레이드]
                        </span>
                      ) : (
                        <span className="ml-1 font-sans text-[10px] text-slate-400">[원소속]</span>
                      )}
                    </span>
                    <span className="shrink-0">
                      {isPickPendingArrival(pk) ? (() => {
                        const r = getPickRangeDisplay(pk);
                        return (
                          <span title="정확한 OVR/POT는 다음 시즌 구단 합류 후 확인됩니다">
                            예상 {r.ovrText}/{r.potText}
                          </span>
                        );
                      })() : (
                        `${pk.ability}/${pk.potential}`
                      )}{' '}
                      · {pk.signingBonusBillion.toFixed(1)}억
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
