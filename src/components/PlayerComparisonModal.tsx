import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Scale,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { getLiveCareerStats } from '../data/playerMetadata';
import { getCareerCurrentIsoDate, resolveAgeAtDate } from '../engine/ageEngine';
import {
  buildPitchRepertoire,
  computeFaQualification,
  computePlayerTradeValue,
} from '../engine/deepFranchise';
import { formatKrwContractSummary } from '../engine/franchiseSystems';
import { estimatePlayerSeasonWar } from '../engine/kboAwardsEngine';
import { formatThrowsBatsKorean } from '../engine/militaryEngine';
import {
  computeEffectiveFieldingAtPosition,
  formatCompactPlayerPosition,
} from '../engine/positionEngine';
import { getScoutedRatingDisplay, getScoutedSortValues } from '../engine/scoutingFogEngine';
import {
  calcAVG,
  calcERA,
  calcOBP,
  calcOPS,
  calcSLG,
  calcWHIP,
  formatIP,
  formatRate2,
  formatRate3,
} from '../engine/stats';
import {
  BatterStats,
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  PitcherStats,
  Player,
  TeamId,
} from '../types/kbo';
import { PlayerCategoryTag } from './PlayerCategoryTag';
import { PlayerPortrait } from './PlayerPortrait';
import { extractPlayerRadarAxes, ScoutingRadarChart } from './PlayerVisualCharts';
import { TeamLogo } from './TeamLogo';

interface PlayerComparisonModalProps {
  career: CareerSave;
  open: boolean;
  initialLeftPlayerId: string | null;
  initialRightPlayerId?: string | null;
  fogOfWarScouting?: boolean;
  onClose: () => void;
  onOpenPlayerDetail?: (playerId: string) => void;
}

interface CompareMetricRow {
  label: string;
  leftVal: number | null;
  rightVal: number | null;
  leftText: string;
  rightText: string;
  lowerIsBetter?: boolean;
  maxScale?: number; // If provided, render symmetrical rating bars
  unit?: string;
}

function getCompareWinner(
  leftVal: number | null,
  rightVal: number | null,
  lowerIsBetter = false
): 'left' | 'right' | 'tie' {
  if (leftVal === null || rightVal === null || !Number.isFinite(leftVal) || !Number.isFinite(rightVal)) {
    return 'tie';
  }
  if (Math.abs(leftVal - rightVal) < 0.0005) return 'tie';
  if (lowerIsBetter) {
    return leftVal < rightVal ? 'left' : 'right';
  }
  return leftVal > rightVal ? 'left' : 'right';
}

function formatAnnualSalaryShort(p: Player): string {
  if (p.contract.currency === 'USD') {
    const usdM = p.contract.annualSalary / 1_000_000;
    return `$${usdM >= 0.1 ? usdM.toFixed(2) : usdM.toFixed(3)}M`;
  }
  return `${Number(p.contract.annualSalary ?? 0).toFixed(2)}억`;
}

function getSalaryKrwBillion(p: Player): number {
  if (p.contract.currency === 'USD') {
    return Number((p.contract.annualSalary * 0.000014).toFixed(2));
  }
  return Number(p.contract.annualSalary ?? 0);
}

function resolveBatterSub(p: Player) {
  const ob = p.ootpRatings?.batting;
  const orun = p.ootpRatings?.baserunning;
  const b = p.v18Ratings?.batting;
  const base = p.ability;
  const defEff = computeEffectiveFieldingAtPosition(p, p.position).effectiveFielding;
  return {
    babip: Math.round(ob?.babip.cur ?? b?.contact ?? base),
    avoidK: Math.round(ob?.avoidK.cur ?? b?.avoid_k ?? base),
    gapPower: Math.round(ob?.gapPower.cur ?? b?.power ?? base),
    hrPower: Math.round(ob?.hrPower.cur ?? b?.power ?? base),
    eye: Math.round(ob?.eye.cur ?? b?.discipline ?? base),
    vsLHP: Math.round(ob?.vsLHP.cur ?? base),
    vsRHP: Math.round(ob?.vsRHP.cur ?? base),
    speed: Math.round(orun?.speed ?? b?.speed ?? base),
    stealAbility: Math.round(orun?.stealAbility ?? b?.steal_production ?? base),
    baserunning: Math.round(orun?.baserunning ?? b?.speed ?? base),
    defense: Math.round(defEff),
  };
}

function resolvePitcherSub(p: Player) {
  const op = p.ootpRatings?.pitching;
  const pt = p.v18Ratings?.pitching;
  const rep = p.pitchRepertoire ?? buildPitchRepertoire(p);
  const base = p.ability;
  return {
    stuff: Math.round(op?.stuff.cur ?? pt?.stuff ?? base),
    control: Math.round(op?.control.cur ?? pt?.control ?? rep.command ?? base),
    hrPrevent: Math.round(op?.hrPrevent.cur ?? pt?.hr_prevention ?? base),
    hitPrevent: Math.round(op?.hitPrevent.cur ?? pt?.run_prevention ?? base),
    stamina: Math.round(op?.stamina ?? pt?.stamina_proxy ?? rep.stamina ?? 55),
    holdRunner: Math.round(op?.holdRunner ?? 60),
    groundballRate: Math.round(op?.groundballRate ?? 49),
    avgVelo: Number((op?.avgVelocityKmh ?? rep.avgVelocityKmh ?? 144).toFixed(1)),
    maxVelo: Number((op?.maxVelocityKmh ?? rep.maxVelocityKmh ?? 150).toFixed(1)),
    pitches: op?.pitches ?? rep.pitches.map((x) => ({ name: x.name, cur: x.grade, pot: x.grade, usagePct: x.usagePct })),
  };
}

export const PlayerComparisonModal: React.FC<PlayerComparisonModalProps> = ({
  career,
  open,
  initialLeftPlayerId,
  initialRightPlayerId = null,
  fogOfWarScouting = false,
  onClose,
  onOpenPlayerDetail,
}) => {
  const [leftId, setLeftId] = useState<string | null>(initialLeftPlayerId);
  const [rightId, setRightId] = useState<string | null>(initialRightPlayerId);
  const [pickerSlot, setPickerSlot] = useState<'left' | 'right' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'전체' | '타자' | '투수'>('전체');
  const [teamFilter, setTeamFilter] = useState<TeamId | 'ALL'>('ALL');

  const allActivePlayers = useMemo(() => {
    return Object.values(career.players)
      .filter((p) => p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적' && p.rosterTier !== '제외후보')
      .sort((a, b) => {
        if (!fogOfWarScouting) return b.ability - a.ability || b.potential - a.potential;
        const sa = getScoutedSortValues(career, a, true);
        const sb = getScoutedSortValues(career, b, true);
        return sb.ovr - sa.ovr || sb.pot - sa.pot || a.name.localeCompare(b.name, 'ko');
      });
  }, [career, fogOfWarScouting]);

  const pickSmartOpponent = (basePlayer: Player | undefined): string | null => {
    if (!basePlayer) return allActivePlayers[1]?.id ?? null;
    const samePos = allActivePlayers.filter(
      (p) =>
        p.id !== basePlayer.id &&
        p.role === basePlayer.role &&
        (p.position === basePlayer.position ||
          (basePlayer.role === '투수' &&
            (basePlayer.pitchRole === '선발') === (p.pitchRole === '선발')))
    );
    const pool = samePos.length > 0 ? samePos : allActivePlayers.filter((p) => p.id !== basePlayer.id && p.role === basePlayer.role);
    if (pool.length === 0) return allActivePlayers.find((p) => p.id !== basePlayer.id)?.id ?? null;
    const baseOvr = fogOfWarScouting ? getScoutedSortValues(career, basePlayer, true).ovr : basePlayer.ability;
    // Prefer a close-OVR peer (using fog-safe midpoint when fogOfWarScouting is ON)
    const sorted = [...pool].sort((a, b) => {
      const aOvr = fogOfWarScouting ? getScoutedSortValues(career, a, true).ovr : a.ability;
      const bOvr = fogOfWarScouting ? getScoutedSortValues(career, b, true).ovr : b.ability;
      const diffA = Math.abs(aOvr - baseOvr);
      const diffB = Math.abs(bOvr - baseOvr);
      const myTeamBonusA = basePlayer.teamId !== career.playerTeamId && a.teamId === career.playerTeamId ? -4 : 0;
      const myTeamBonusB = basePlayer.teamId !== career.playerTeamId && b.teamId === career.playerTeamId ? -4 : 0;
      return diffA + myTeamBonusA - (diffB + myTeamBonusB);
    });
    return sorted[0]?.id ?? null;
  };

  useEffect(() => {
    if (!open) return;
    const resolvedLeft = initialLeftPlayerId && career.players[initialLeftPlayerId]
      ? initialLeftPlayerId
      : allActivePlayers.find((p) => p.teamId === career.playerTeamId)?.id ?? allActivePlayers[0]?.id ?? null;
    setLeftId(resolvedLeft);
    if (initialRightPlayerId && career.players[initialRightPlayerId] && initialRightPlayerId !== resolvedLeft) {
      setRightId(initialRightPlayerId);
    } else {
      const leftPl = resolvedLeft ? career.players[resolvedLeft] : undefined;
      setRightId(pickSmartOpponent(leftPl));
    }
    setPickerSlot(null);
    setSearchQuery('');
    setRoleFilter('전체');
    setTeamFilter('ALL');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialLeftPlayerId, initialRightPlayerId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pickerSlot) setPickerSlot(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, pickerSlot, onClose]);

  const leftPlayer = leftId ? career.players[leftId] : undefined;
  const rightPlayer = rightId ? career.players[rightId] : undefined;
  const isoDate = useMemo(() => getCareerCurrentIsoDate(career), [career]);

  const suggestedPeers = useMemo(() => {
    if (!leftPlayer) return [];
    const leftOvr = fogOfWarScouting ? getScoutedSortValues(career, leftPlayer, true).ovr : leftPlayer.ability;
    return allActivePlayers
      .filter(
        (p) =>
          p.id !== leftPlayer.id &&
          p.id !== rightPlayer?.id &&
          p.role === leftPlayer.role &&
          (p.position === leftPlayer.position ||
            (leftPlayer.role === '투수' && (p.pitchRole === '선발') === (leftPlayer.pitchRole === '선발')))
      )
      .sort((a, b) => {
        const aOvr = fogOfWarScouting ? getScoutedSortValues(career, a, true).ovr : a.ability;
        const bOvr = fogOfWarScouting ? getScoutedSortValues(career, b, true).ovr : b.ability;
        const myBoostA = a.teamId === career.playerTeamId ? -5 : 0;
        const myBoostB = b.teamId === career.playerTeamId ? -5 : 0;
        return Math.abs(aOvr - leftOvr) + myBoostA - (Math.abs(bOvr - leftOvr) + myBoostB);
      })
      .slice(0, 6);
  }, [allActivePlayers, leftPlayer, rightPlayer?.id, career, fogOfWarScouting]);

  const filteredPickerPlayers = useMemo(() => {
    if (!pickerSlot) return [];
    const q = searchQuery.trim().toLowerCase();
    return allActivePlayers
      .filter((p) => {
        if (roleFilter !== '전체' && p.role !== roleFilter) return false;
        if (teamFilter !== 'ALL' && p.teamId !== teamFilter) return false;
        if (!q) return true;
        const teamName = KBO_TEAMS[p.teamId]?.name.toLowerCase() ?? '';
        const teamShort = KBO_TEAMS[p.teamId]?.shortName.toLowerCase() ?? '';
        return (
          p.name.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q) ||
          teamName.includes(q) ||
          teamShort.includes(q)
        );
      })
      .slice(0, 40);
  }, [allActivePlayers, pickerSlot, searchQuery, roleFilter, teamFilter]);

  const comparisonData = useMemo(() => {
    if (!leftPlayer || !rightPlayer) return null;

    const leftAge = resolveAgeAtDate(leftPlayer, isoDate);
    const rightAge = resolveAgeAtDate(rightPlayer, isoDate);
    const leftWar = estimatePlayerSeasonWar(leftPlayer);
    const rightWar = estimatePlayerSeasonWar(rightPlayer);
    const leftTradeVal = computePlayerTradeValue(leftPlayer);
    const rightTradeVal = computePlayerTradeValue(rightPlayer);
    const leftSalKrw = getSalaryKrwBillion(leftPlayer);
    const rightSalKrw = getSalaryKrwBillion(rightPlayer);
    const sameRole = leftPlayer.role === rightPlayer.role;
    const leftScout = getScoutedRatingDisplay(career, leftPlayer, fogOfWarScouting);
    const rightScout = getScoutedRatingDisplay(career, rightPlayer, fogOfWarScouting);
    const anyFogged = leftScout.isFogged || rightScout.isFogged;

    const coreRows: CompareMetricRow[] = [
      {
        label: '종합 능력치 (OVR)',
        leftVal: leftScout.isFogged ? null : leftPlayer.ability,
        rightVal: rightScout.isFogged ? null : rightPlayer.ability,
        leftText: leftScout.ovrText,
        rightText: rightScout.ovrText,
        maxScale: anyFogged ? undefined : 99,
      },
      {
        label: '잠재력 (POT)',
        leftVal: leftScout.isFogged ? null : leftPlayer.potential,
        rightVal: rightScout.isFogged ? null : rightPlayer.potential,
        leftText: leftScout.potText,
        rightText: rightScout.potText,
        maxScale: anyFogged ? undefined : 99,
      },
      {
        label: '성장 여력',
        leftVal: leftScout.isFogged ? null : Math.max(0, leftPlayer.potential - leftPlayer.ability),
        rightVal: rightScout.isFogged ? null : Math.max(0, rightPlayer.potential - rightPlayer.ability),
        leftText: leftScout.isFogged ? '스카우트 필요' : `+${Math.max(0, leftPlayer.potential - leftPlayer.ability)}`,
        rightText: rightScout.isFogged ? '스카우트 필요' : `+${Math.max(0, rightPlayer.potential - rightPlayer.ability)}`,
      },
      {
        label: '트레이드 가치',
        leftVal: leftScout.isFogged ? null : leftTradeVal.index,
        rightVal: rightScout.isFogged ? null : rightTradeVal.index,
        leftText: leftScout.isFogged ? '미정찰' : `${leftTradeVal.index}점 (${leftTradeVal.tierLabel})`,
        rightText: rightScout.isFogged ? '미정찰' : `${rightTradeVal.index}점 (${rightTradeVal.tierLabel})`,
      },
      {
        label: '시즌 추정 WAR',
        leftVal: leftWar,
        rightVal: rightWar,
        leftText: leftWar.toFixed(2),
        rightText: rightWar.toFixed(2),
      },
      {
        label: '만 나이 (젊을수록 유리)',
        leftVal: leftAge,
        rightVal: rightAge,
        leftText: `만 ${leftAge}세`,
        rightText: `만 ${rightAge}세`,
        lowerIsBetter: true,
      },
      {
        label: '연봉 부담 (낮을수록 가성비)',
        leftVal: leftSalKrw,
        rightVal: rightSalKrw,
        leftText: formatAnnualSalaryShort(leftPlayer),
        rightText: formatAnnualSalaryShort(rightPlayer),
        lowerIsBetter: true,
      },
    ];

    let ratingRows: CompareMetricRow[] = [];
    let seasonRows: CompareMetricRow[] = [];
    let careerRows: CompareMetricRow[] = [];
    let leftPitches: { name: string; cur: number }[] = [];
    let rightPitches: { name: string; cur: number }[] = [];

    if (sameRole && leftPlayer.role === '타자') {
      const lb = resolveBatterSub(leftPlayer);
      const rb = resolveBatterSub(rightPlayer);
      ratingRows = [
        { label: '인플레이 타율 (BABIP)', leftVal: lb.babip, rightVal: rb.babip, leftText: String(lb.babip), rightText: String(rb.babip), maxScale: 99 },
        { label: '삼진 회피 (Avoid K)', leftVal: lb.avoidK, rightVal: rb.avoidK, leftText: String(lb.avoidK), rightText: String(rb.avoidK), maxScale: 99 },
        { label: '홈런 파워 (HR Power)', leftVal: lb.hrPower, rightVal: rb.hrPower, leftText: String(lb.hrPower), rightText: String(rb.hrPower), maxScale: 99 },
        { label: '장타 갭 파워 (Gap)', leftVal: lb.gapPower, rightVal: rb.gapPower, leftText: String(lb.gapPower), rightText: String(rb.gapPower), maxScale: 99 },
        { label: '선구안 (Eye / BB)', leftVal: lb.eye, rightVal: rb.eye, leftText: String(lb.eye), rightText: String(rb.eye), maxScale: 99 },
        { label: '좌투 상성 (vs LHP)', leftVal: lb.vsLHP, rightVal: rb.vsLHP, leftText: String(lb.vsLHP), rightText: String(rb.vsLHP), maxScale: 99 },
        { label: '우투 상성 (vs RHP)', leftVal: lb.vsRHP, rightVal: rb.vsRHP, leftText: String(lb.vsRHP), rightText: String(rb.vsRHP), maxScale: 99 },
        { label: '주력 (Speed)', leftVal: lb.speed, rightVal: rb.speed, leftText: String(lb.speed), rightText: String(rb.speed), maxScale: 99 },
        { label: '도루 능력 (Steal)', leftVal: lb.stealAbility, rightVal: rb.stealAbility, leftText: String(lb.stealAbility), rightText: String(rb.stealAbility), maxScale: 99 },
        { label: '수비력 (주포지션)', leftVal: lb.defense, rightVal: rb.defense, leftText: String(lb.defense), rightText: String(rb.defense), maxScale: 99 },
      ];

      const ls = leftPlayer.stats as BatterStats;
      const rs = rightPlayer.stats as BatterStats;
      const lAvg = calcAVG(ls.H, ls.AB);
      const rAvg = calcAVG(rs.H, rs.AB);
      const lObp = calcOBP(ls.H, ls.BB, ls.HBP, ls.AB, ls.SF);
      const rObp = calcOBP(rs.H, rs.BB, rs.HBP, rs.AB, rs.SF);
      const lSlg = calcSLG(ls.TB, ls.AB);
      const rSlg = calcSLG(rs.TB, rs.AB);
      const lOps = calcOPS(ls);
      const rOps = calcOPS(rs);

      seasonRows = [
        { label: '경기 (G) / 타석 (PA)', leftVal: ls.PA ?? 0, rightVal: rs.PA ?? 0, leftText: `${ls.G ?? 0}G · ${ls.PA ?? 0}PA`, rightText: `${rs.G ?? 0}G · ${rs.PA ?? 0}PA` },
        { label: '타율 (AVG)', leftVal: lAvg, rightVal: rAvg, leftText: formatRate3(lAvg), rightText: formatRate3(rAvg) },
        { label: '출루율 (OBP)', leftVal: lObp, rightVal: rObp, leftText: formatRate3(lObp), rightText: formatRate3(rObp) },
        { label: '장타율 (SLG)', leftVal: lSlg, rightVal: rSlg, leftText: formatRate3(lSlg), rightText: formatRate3(rSlg) },
        { label: 'OPS', leftVal: lOps, rightVal: rOps, leftText: formatRate3(lOps), rightText: formatRate3(rOps) },
        { label: '안타 (H)', leftVal: ls.H ?? 0, rightVal: rs.H ?? 0, leftText: String(ls.H ?? 0), rightText: String(rs.H ?? 0) },
        { label: '홈런 (HR)', leftVal: ls.HR ?? 0, rightVal: rs.HR ?? 0, leftText: String(ls.HR ?? 0), rightText: String(rs.HR ?? 0) },
        { label: '타점 (RBI)', leftVal: ls.RBI ?? 0, rightVal: rs.RBI ?? 0, leftText: String(ls.RBI ?? 0), rightText: String(rs.RBI ?? 0) },
        { label: '득점 (R)', leftVal: ls.R ?? 0, rightVal: rs.R ?? 0, leftText: String(ls.R ?? 0), rightText: String(rs.R ?? 0) },
        { label: '도루 (SB)', leftVal: ls.SB ?? 0, rightVal: rs.SB ?? 0, leftText: String(ls.SB ?? 0), rightText: String(rs.SB ?? 0) },
      ];

      const lc = getLiveCareerStats(leftPlayer) as CareerBatterStats;
      const rc = getLiveCareerStats(rightPlayer) as CareerBatterStats;
      const lcAvg = lc && lc.AB > 0 ? lc.H / lc.AB : null;
      const rcAvg = rc && rc.AB > 0 ? rc.H / rc.AB : null;
      careerRows = [
        { label: '통산 경기', leftVal: lc?.G ?? 0, rightVal: rc?.G ?? 0, leftText: `${lc?.G ?? 0}G`, rightText: `${rc?.G ?? 0}G` },
        { label: '통산 타율', leftVal: lcAvg, rightVal: rcAvg, leftText: formatRate3(lcAvg), rightText: formatRate3(rcAvg) },
        { label: '통산 안타', leftVal: lc?.H ?? 0, rightVal: rc?.H ?? 0, leftText: String(lc?.H ?? 0), rightText: String(rc?.H ?? 0) },
        { label: '통산 홈런', leftVal: lc?.HR ?? 0, rightVal: rc?.HR ?? 0, leftText: String(lc?.HR ?? 0), rightText: String(rc?.HR ?? 0) },
        { label: '통산 타점', leftVal: lc?.RBI ?? 0, rightVal: rc?.RBI ?? 0, leftText: String(lc?.RBI ?? 0), rightText: String(rc?.RBI ?? 0) },
        { label: '통산 도루', leftVal: lc?.SB ?? 0, rightVal: rc?.SB ?? 0, leftText: String(lc?.SB ?? 0), rightText: String(rc?.SB ?? 0) },
      ];
    } else if (sameRole && leftPlayer.role === '투수') {
      const lp = resolvePitcherSub(leftPlayer);
      const rp = resolvePitcherSub(rightPlayer);
      leftPitches = lp.pitches.map((x) => ({ name: x.name, cur: Math.round(x.cur) }));
      rightPitches = rp.pitches.map((x) => ({ name: x.name, cur: Math.round(x.cur) }));

      ratingRows = [
        { label: '구위 (Stuff)', leftVal: lp.stuff, rightVal: rp.stuff, leftText: String(lp.stuff), rightText: String(rp.stuff), maxScale: 99 },
        { label: '제구 (Control)', leftVal: lp.control, rightVal: rp.control, leftText: String(lp.control), rightText: String(rp.control), maxScale: 99 },
        { label: '피홈런 억제 (HR Prev)', leftVal: lp.hrPrevent, rightVal: rp.hrPrevent, leftText: String(lp.hrPrevent), rightText: String(rp.hrPrevent), maxScale: 99 },
        { label: '피안타 억제 (Hit Prev)', leftVal: lp.hitPrevent, rightVal: rp.hitPrevent, leftText: String(lp.hitPrevent), rightText: String(rp.hitPrevent), maxScale: 99 },
        { label: '체력 (Stamina)', leftVal: lp.stamina, rightVal: rp.stamina, leftText: String(lp.stamina), rightText: String(rp.stamina), maxScale: 99 },
        { label: '주자 견제 (Hold)', leftVal: lp.holdRunner, rightVal: rp.holdRunner, leftText: String(lp.holdRunner), rightText: String(rp.holdRunner), maxScale: 99 },
        { label: '평균 구속 (km/h)', leftVal: lp.avgVelo, rightVal: rp.avgVelo, leftText: `${lp.avgVelo.toFixed(1)}`, rightText: `${rp.avgVelo.toFixed(1)}`, maxScale: 160 },
        { label: '최고 구속 (km/h)', leftVal: lp.maxVelo, rightVal: rp.maxVelo, leftText: `${lp.maxVelo.toFixed(1)}`, rightText: `${rp.maxVelo.toFixed(1)}`, maxScale: 165 },
      ];

      const ls = leftPlayer.stats as PitcherStats;
      const rs = rightPlayer.stats as PitcherStats;
      const lEra = calcERA(ls.ER, ls.outs);
      const rEra = calcERA(rs.ER, rs.outs);
      const lWhip = calcWHIP(ls.H, ls.BB, ls.outs);
      const rWhip = calcWHIP(rs.H, rs.BB, rs.outs);

      seasonRows = [
        { label: '경기 (G) / 선발 (GS)', leftVal: ls.G ?? 0, rightVal: rs.G ?? 0, leftText: `${ls.G ?? 0}G (${ls.GS ?? 0}GS)`, rightText: `${rs.G ?? 0}G (${rs.GS ?? 0}GS)` },
        { label: '이닝 (IP)', leftVal: ls.outs ?? 0, rightVal: rs.outs ?? 0, leftText: formatIP(ls.outs), rightText: formatIP(rs.outs) },
        { label: '평균자책점 (ERA)', leftVal: lEra, rightVal: rEra, leftText: formatRate2(lEra), rightText: formatRate2(rEra), lowerIsBetter: true },
        { label: 'WHIP', leftVal: lWhip, rightVal: rWhip, leftText: formatRate2(lWhip), rightText: formatRate2(rWhip), lowerIsBetter: true },
        { label: '승 / 패 (W-L)', leftVal: ls.W ?? 0, rightVal: rs.W ?? 0, leftText: `${ls.W ?? 0}승 ${ls.L ?? 0}패`, rightText: `${rs.W ?? 0}승 ${rs.L ?? 0}패` },
        { label: '세이브 / 홀드', leftVal: (ls.SV ?? 0) + (ls.HLD ?? 0), rightVal: (rs.SV ?? 0) + (rs.HLD ?? 0), leftText: `${ls.SV ?? 0}SV · ${ls.HLD ?? 0}HLD`, rightText: `${rs.SV ?? 0}SV · ${rs.HLD ?? 0}HLD` },
        { label: '탈삼진 (SO)', leftVal: ls.SO ?? 0, rightVal: rs.SO ?? 0, leftText: String(ls.SO ?? 0), rightText: String(rs.SO ?? 0) },
        { label: '피홈런 (HR)', leftVal: ls.HR ?? 0, rightVal: rs.HR ?? 0, leftText: String(ls.HR ?? 0), rightText: String(rs.HR ?? 0), lowerIsBetter: true },
      ];

      const lc = getLiveCareerStats(leftPlayer) as CareerPitcherStats;
      const rc = getLiveCareerStats(rightPlayer) as CareerPitcherStats;
      const lcEra = lc && lc.outs > 0 ? (lc.ER * 27) / lc.outs : null;
      const rcEra = rc && rc.outs > 0 ? (rc.ER * 27) / rc.outs : null;
      careerRows = [
        { label: '통산 경기', leftVal: lc?.G ?? 0, rightVal: rc?.G ?? 0, leftText: `${lc?.G ?? 0}G`, rightText: `${rc?.G ?? 0}G` },
        { label: '통산 이닝', leftVal: lc?.outs ?? 0, rightVal: rc?.outs ?? 0, leftText: formatIP(lc?.outs ?? 0), rightText: formatIP(rc?.outs ?? 0) },
        { label: '통산 ERA', leftVal: lcEra, rightVal: rcEra, leftText: formatRate2(lcEra), rightText: formatRate2(rcEra), lowerIsBetter: true },
        { label: '통산 승-패', leftVal: lc?.W ?? 0, rightVal: rc?.W ?? 0, leftText: `${lc?.W ?? 0}승 ${lc?.L ?? 0}패`, rightText: `${rc?.W ?? 0}승 ${rc?.L ?? 0}패` },
        { label: '통산 세이브/홀드', leftVal: (lc?.SV ?? 0) + (lc?.HLD ?? 0), rightVal: (rc?.SV ?? 0) + (rc?.HLD ?? 0), leftText: `${lc?.SV ?? 0}SV · ${lc?.HLD ?? 0}HLD`, rightText: `${rc?.SV ?? 0}SV · ${rc?.HLD ?? 0}HLD` },
        { label: '통산 탈삼진', leftVal: lc?.SO ?? 0, rightVal: rc?.SO ?? 0, leftText: String(lc?.SO ?? 0), rightText: String(rc?.SO ?? 0) },
      ];
    }

    // Tally wins across visible core (+ rating rows only when neither player is fogged)
    let leftWins = 0;
    let rightWins = 0;
    for (const r of anyFogged ? coreRows : [...coreRows, ...ratingRows]) {
      const w = getCompareWinner(r.leftVal, r.rightVal, r.lowerIsBetter);
      if (w === 'left') leftWins++;
      else if (w === 'right') rightWins++;
    }

    return {
      sameRole,
      leftAge,
      rightAge,
      leftFa: computeFaQualification(career, leftPlayer),
      rightFa: computeFaQualification(career, rightPlayer),
      coreRows,
      ratingRows,
      seasonRows,
      careerRows,
      leftPitches,
      rightPitches,
      leftWins,
      rightWins,
    };
  }, [career, fogOfWarScouting, isoDate, leftPlayer, rightPlayer]);

  if (!open) return null;

  const renderPlayerCard = (p: Player | undefined, slot: 'left' | 'right', age?: number) => {
    const isLeft = slot === 'left';
    const accentRing = isLeft
      ? 'border-sky-500/40 bg-sky-500/[0.04]'
      : 'border-amber-500/40 bg-amber-500/[0.04]';
    const badgeCls = isLeft
      ? 'bg-sky-600 text-white'
      : 'bg-amber-600 text-white';

    if (!p) {
      return (
        <button
          type="button"
          onClick={() => setPickerSlot(slot)}
          className={`p-4 rounded-lg border-2 border-dashed ${accentRing} text-center hover:opacity-90 transition cursor-pointer`}
        >
          <div className="text-xs font-bold text-slate-500">비교할 선수 선택</div>
        </button>
      );
    }

    const teamInfo = KBO_TEAMS[p.teamId];
    const contractLine =
      p.contract.currency === 'USD'
        ? `${p.contract.years}년 $${(p.contract.totalValue / 1_000_000).toFixed(2)}M`
        : formatKrwContractSummary({
            years: p.contract.years,
            totalBillion: p.contract.totalValue,
            annualSalaryBillion: p.contract.annualSalary,
            signingBonusBillion: p.contract.signingBonus,
            incentiveTotalBillion: p.contract.incentiveTotalBillion,
            startSeason: p.contract.startSeason ?? career.season,
          });

    return (
      <div className={`p-3.5 rounded-lg border ${accentRing} space-y-2.5`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onOpenPlayerDetail?.(p.id)}
              className="shrink-0 cursor-pointer"
              title="선수 상세 프로필 열기"
            >
              <PlayerPortrait player={p} season={career.season} size="sm" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${badgeCls}`}>
                  {isLeft ? '선수 A' : '선수 B'}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenPlayerDetail?.(p.id)}
                  className="text-sm font-extrabold text-slate-900 dark:text-white hover:underline truncate cursor-pointer"
                >
                  {p.name}
                </button>
                <PlayerCategoryTag category={p.category} />
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 flex-wrap">
                <TeamLogo teamId={p.teamId} size="xs" />
                <span className="font-semibold">{teamInfo?.shortName ?? p.teamId}</span>
                <span>·</span>
                <span className="font-semibold">{formatCompactPlayerPosition(p)}</span>
                {p.pitchRole && <span>({p.pitchRole})</span>}
                <span>·</span>
                <span>만 {age ?? p.age}세</span>
                <span>·</span>
                <span>{formatThrowsBatsKorean(p.throws, p.bats, p)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPickerSlot(slot);
              setSearchQuery('');
              setRoleFilter(
                slot === 'right' && leftPlayer
                  ? leftPlayer.role
                  : slot === 'left' && rightPlayer
                  ? rightPlayer.role
                  : '전체'
              );
            }}
            className="px-2 py-1 rounded text-[11px] font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
          >
            변경
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 text-[11px]">
          {(() => {
            const sv = getScoutedRatingDisplay(career, p, fogOfWarScouting);
            return (
              <div className="font-mono-stats">
                <span className="text-slate-500">OVR </span>
                <strong
                  className={`text-sm ${
                    sv.isFogged
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-orange-600 dark:text-orange-400'
                  }`}
                >
                  {sv.ovrText}
                </strong>
                <span className="text-slate-400"> / POT </span>
                <strong className="text-slate-800 dark:text-slate-200">{sv.potText}</strong>
              </div>
            );
          })()}
          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate" title={contractLine}>
            {p.rosterTier} · {p.serviceYears}년차 · {formatAnnualSalaryShort(p)}
          </div>
        </div>
      </div>
    );
  };

  const renderMetricRow = (row: CompareMetricRow) => {
    const winner = getCompareWinner(row.leftVal, row.rightVal, row.lowerIsBetter);
    const leftWin = winner === 'left';
    const rightWin = winner === 'right';
    const maxScale = row.maxScale ?? 0;

    return (
      <div
        key={row.label}
        className="grid grid-cols-[1fr_minmax(120px,160px)_1fr] items-center gap-2 py-1.5 border-b border-slate-100 dark:border-slate-800/70 last:border-b-0 text-xs"
      >
        {/* Left side */}
        <div className="flex items-center justify-end gap-2 min-w-0">
          {maxScale > 0 && row.leftVal !== null && (
            <div className="hidden sm:flex flex-1 justify-end h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden max-w-[130px]">
              <div
                className={`h-full rounded-full ${leftWin ? 'bg-sky-500' : 'bg-slate-400/60 dark:bg-slate-600'}`}
                style={{ width: `${Math.max(4, Math.min(100, (row.leftVal / maxScale) * 100))}%` }}
              />
            </div>
          )}
          <span
            className={`font-mono-stats text-right ${
              leftWin
                ? 'font-extrabold text-sky-600 dark:text-sky-400'
                : 'font-semibold text-slate-700 dark:text-slate-300'
            }`}
          >
            {row.leftText}
          </span>
        </div>

        {/* Center label */}
        <div className="text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate px-1">
          {row.label}
        </div>

        {/* Right side */}
        <div className="flex items-center justify-start gap-2 min-w-0">
          <span
            className={`font-mono-stats text-left ${
              rightWin
                ? 'font-extrabold text-amber-600 dark:text-amber-400'
                : 'font-semibold text-slate-700 dark:text-slate-300'
            }`}
          >
            {row.rightText}
          </span>
          {maxScale > 0 && row.rightVal !== null && (
            <div className="hidden sm:flex flex-1 justify-start h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden max-w-[130px]">
              <div
                className={`h-full rounded-full ${rightWin ? 'bg-amber-500' : 'bg-slate-400/60 dark:bg-slate-600'}`}
                style={{ width: `${Math.max(4, Math.min(100, (row.rightVal / maxScale) * 100))}%` }}
              />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="ui-popup fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              선수 1:1 정밀 비교
            </h2>
            <span className="hidden sm:inline text-[11px] text-slate-500">
              OVR · POT · 세부능력치 · 시즌/통산 성적 · 연봉 비교
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {leftId && rightId && (
              <button
                type="button"
                onClick={() => {
                  setLeftId(rightId);
                  setRightId(leftId);
                }}
                className="px-2.5 py-1 rounded text-[11px] font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                title="좌우 선수 바꾸기"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>좌우 교체</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Player Cards Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {renderPlayerCard(leftPlayer, 'left', comparisonData?.leftAge)}
            {renderPlayerCard(rightPlayer, 'right', comparisonData?.rightAge)}
          </div>

          {/* Quick Recommended Comparison Peers */}
          {suggestedPeers.length > 0 && !pickerSlot && (
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              <span className="font-bold text-slate-500 dark:text-slate-400 mr-1">
                빠른 비교 추천 (선수 B):
              </span>
              {suggestedPeers.map((sp) => {
                const spScout = getScoutedRatingDisplay(career, sp, fogOfWarScouting);
                return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setRightId(sp.id)}
                  className="px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300 font-semibold transition cursor-pointer"
                >
                  {sp.name} ({KBO_TEAMS[sp.teamId]?.shortName} · {spScout.ovrText})
                </button>
                );
              })}
            </div>
          )}

          {/* Inline Player Picker Drawer */}
          {pickerSlot && (
            <div className="p-3.5 rounded-lg border border-orange-500/40 bg-orange-500/[0.04] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-orange-700 dark:text-orange-300">
                  {pickerSlot === 'left' ? '선수 A 선택' : '선수 B 선택'}
                </div>
                <button
                  type="button"
                  onClick={() => setPickerSlot(null)}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  선택 닫기
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="선수명 · 구단 · 포지션 검색..."
                    autoFocus
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(['전체', '타자', '투수'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoleFilter(r)}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        roleFilter === r
                          ? 'bg-orange-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <select
                  value={teamFilter}
                  onChange={(e) => setTeamFilter(e.target.value as TeamId | 'ALL')}
                  className="px-2 py-1 rounded text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="ALL">전 {getActiveTeamIds(career).length}구단</option>
                  {getActiveTeamIds(career).map((tid) => (
                    <option key={tid} value={tid}>
                      {KBO_TEAMS[tid].shortName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {filteredPickerPlayers.map((cand) => {
                  const alreadyOther =
                    (pickerSlot === 'left' && cand.id === rightId) ||
                    (pickerSlot === 'right' && cand.id === leftId);
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      disabled={alreadyOther}
                      onClick={() => {
                        if (pickerSlot === 'left') setLeftId(cand.id);
                        else setRightId(cand.id);
                        setPickerSlot(null);
                      }}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-left text-xs transition ${
                        alreadyOther
                          ? 'opacity-40 cursor-not-allowed border-slate-200 dark:border-slate-800'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-orange-500 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <TeamLogo teamId={cand.teamId} size="xs" />
                        <span className="font-bold text-slate-900 dark:text-white truncate">{cand.name}</span>
                        <span className="text-[10px] text-slate-500 shrink-0">
                          {cand.position} · {cand.age}세
                        </span>
                      </div>
                      <span className="font-mono-stats text-[11px] font-bold text-orange-600 dark:text-orange-400 shrink-0">
                        {(() => {
                          const sv = getScoutedRatingDisplay(career, cand, fogOfWarScouting);
                          return `${sv.ovrText}/${sv.potText}`;
                        })()}
                      </span>
                    </button>
                  );
                })}
                {filteredPickerPlayers.length === 0 && (
                  <div className="col-span-full py-6 text-center text-xs text-slate-400">
                    조건에 맞는 선수가 없습니다.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Comparison Results */}
          {leftPlayer && rightPlayer && comparisonData && (
            <>
              {/* Summary Verdict Banner */}
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-bold">
                  <Sparkles className="w-4 h-4 text-orange-500 shrink-0" />
                  <span>종합 비교 판정:</span>
                  <span className="text-sky-600 dark:text-sky-400">
                    {leftPlayer.name} {comparisonData.leftWins}개 항목 우위
                  </span>
                  <span className="text-slate-400">vs</span>
                  <span className="text-amber-600 dark:text-amber-400">
                    {rightPlayer.name} {comparisonData.rightWins}개 항목 우위
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {getScoutedRatingDisplay(career, leftPlayer, fogOfWarScouting).isFogged ||
                  getScoutedRatingDisplay(career, rightPlayer, fogOfWarScouting).isFogged ? (
                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                      안개 스카우팅 ON — 미확인 선수 상세에서 정밀 스카우트 파견 시 세부능력치 비교 해금
                    </span>
                  ) : (
                    <>
                      {leftPlayer.ability > rightPlayer.ability
                        ? `즉시 전력: ${leftPlayer.name} (+${leftPlayer.ability - rightPlayer.ability})`
                        : rightPlayer.ability > leftPlayer.ability
                        ? `즉시 전력: ${rightPlayer.name} (+${rightPlayer.ability - leftPlayer.ability})`
                        : '즉시 전력 동급'}
                      {' · '}
                      {leftPlayer.potential > rightPlayer.potential
                        ? `장기 잠재력: ${leftPlayer.name} (+${leftPlayer.potential - rightPlayer.potential})`
                        : rightPlayer.potential > leftPlayer.potential
                        ? `장기 잠재력: ${rightPlayer.name} (+${rightPlayer.potential - leftPlayer.potential})`
                        : '잠재력 동급'}
                    </>
                  )}
                </div>
              </div>

              {/* Section 1: Core Overview & Value */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80">
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 mb-2 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-orange-500" />
                  <span>종합 능력치 · 가치 · 계약 비교</span>
                </div>
                {comparisonData.coreRows.map(renderMetricRow)}
              </div>

              {/* Section 2: OOTP Detailed Ratings */}
              {comparisonData.sameRole ? (
                getScoutedRatingDisplay(career, leftPlayer, fogOfWarScouting).isFogged ||
                getScoutedRatingDisplay(career, rightPlayer, fogOfWarScouting).isFogged ? (
                  <div className="p-3.5 rounded-lg border border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20 text-xs text-amber-800 dark:text-amber-300">
                    리얼 스카우팅(안개) 모드 활성화 중: 미스카우팅 선수의 세부능력치 비교는 숨겨집니다. 선수 이름을 클릭해 상세 창에서 정밀 스카우트 파견(0.2억) 후 정밀 비교를 확인하세요.
                  </div>
                ) : (
                <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 space-y-2">
                  <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-sky-500" />
                    <span>
                      세부능력치 비교 ({leftPlayer.role === '타자' ? '타격 · 주루 · 수비' : '투구 · 구속'})
                    </span>
                  </div>
                  <div className="py-2 rounded-lg bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/80 flex justify-center">
                    <ScoutingRadarChart
                      primaryAxes={extractPlayerRadarAxes(leftPlayer)}
                      primaryLabel={leftPlayer.name}
                      primaryColor="#0EA5E9"
                      secondaryAxes={extractPlayerRadarAxes(rightPlayer)}
                      secondaryLabel={rightPlayer.name}
                      secondaryColor="#F59E0B"
                      title="1:1 스카우팅 레이더 오버레이"
                      size={224}
                    />
                  </div>
                  <div>{comparisonData.ratingRows.map(renderMetricRow)}</div>

                  {leftPlayer.role === '투수' &&
                    (comparisonData.leftPitches.length > 0 || comparisonData.rightPitches.length > 0) && (
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                        <div>
                          <div className="font-bold text-sky-600 dark:text-sky-400 mb-1">
                            {leftPlayer.name} 구종 레퍼토리
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {comparisonData.leftPitches.map((pt) => (
                              <span
                                key={pt.name}
                                className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 font-mono-stats font-semibold text-sky-700 dark:text-sky-300"
                              >
                                {pt.name} {pt.cur}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div>
                          <div className="font-bold text-amber-600 dark:text-amber-400 mb-1">
                            {rightPlayer.name} 구종 레퍼토리
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {comparisonData.rightPitches.map((pt) => (
                              <span
                                key={pt.name}
                                className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 font-mono-stats font-semibold text-amber-700 dark:text-amber-300"
                              >
                                {pt.name} {pt.cur}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                </div>
                )
              ) : (
                <div className="p-3 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                  타자와 투수를 교차 비교 중입니다. 세부 타격/투구 지표와 시즌 성적 비교는 같은 포지션 군(타자 vs 타자, 투수 vs 투수) 선택 시 표시됩니다.
                </div>
              )}

              {/* Section 3 & 4: Season Stats + Career Stats */}
              {comparisonData.sameRole && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80">
                    <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 mb-2">
                      {career.season} 정규시즌 성적 비교
                    </div>
                    {comparisonData.seasonRows.map(renderMetricRow)}
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80">
                    <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 mb-2">
                      KBO 통산 누적 기록 비교
                    </div>
                    {comparisonData.careerRows.map(renderMetricRow)}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
