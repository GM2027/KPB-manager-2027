import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Award,
  Briefcase,
  CalendarDays,
  Globe2,
  Lock,
  Scale,
  Shield,
  TrendingUp,
  X,
} from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import { getLiveCareerStats, getNationalityDisplay, getTwoWayLiveCareerStats } from '../data/playerMetadata';
import {
  formatKrwContractSummary,
  isPlayerOnNationalTeamDuty,
} from '../engine/franchiseSystems';
import {
  buildBattingProfile,
  buildPitchRepertoire,
  buildPlayerAgent,
  changePlayerUniformNumber,
  computeFaQualification,
  computePlayerTradeValue,
  getAvailableUniformNumbers,
} from '../engine/deepFranchise';
import {
  evaluateFranchiseStar,
  evaluatePlayerTradeValuationDetailed,
} from '../engine/franchiseStarEngine';
import {
  getTradeBlockIneligibilityReason,
  MAX_TRADE_BLOCK_PLAYERS,
  togglePlayerOnTradeBlock,
  togglePlayerTradeBlocked,
} from '../engine/incomingTradeEngine';
import { formatOverseasLeagueLabel } from '../engine/overseasProgressionEngine';
import { getBreakoutStatusBadge } from '../engine/unexpectedStarEngine';
import { buildPlayerTradeHistory } from '../engine/playerTradeHistoryEngine';
import { evaluateOpeningDayRookieEligibility } from '../engine/kboAwardsEngine';
import { KboRoyTrophyIcon } from './KboAwardTrophyIcons';
import {
  computeYoYSalaryChange,
  countDistinctMlbSeasons,
  getPlayerContractExpiryAlert,
  getPlayerRetirementAlert,
  isMlbHistoryEntry,
  isNpbHistoryEntry,
} from '../engine/leagueLifeEngine';
import {
  canHoldPlayerMeeting,
  getDissatisfactionLevel,
  getPlayerDissatisfaction,
  getReSignResistanceAssessment,
} from '../engine/dissatisfactionEngine';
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
import { computeBatterSaber, computePitcherSaber, computeSaberLeagueEnv } from '../engine/sabermetrics';

/** 세이버 지표 한 줄 (표시 전용) */
const SaberStrip: React.FC<{ items: { k: string; v: string; hint: string; tone?: 'good' | 'bad' | null }[] }> = ({ items }) => (
  <div className="flex flex-wrap gap-1">
    {items.map((it) => (
      <span
        key={it.k}
        title={it.hint}
        className={`inline-flex items-baseline gap-1 px-1.5 py-0.5 rounded border text-[10.5px] font-mono-stats ${
          it.tone === 'good'
            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
            : it.tone === 'bad'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-300'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300'
        }`}
      >
        <span className="text-[9.5px] font-bold opacity-70">{it.k}</span>
        <span className="font-black">{it.v}</span>
      </span>
    ))}
  </div>
);

const fmtSaber = (v: number | null, digits: number, suffix = ''): string =>
  v === null || !Number.isFinite(v) ? '—' : `${v.toFixed(digits).replace(/^-(0(\.0+)?)$/, '$1')}${suffix}`;
const fmtRate = (v: number | null): string => (v === null || !Number.isFinite(v) ? '—' : v.toFixed(3).replace(/^0(?=\.)/, '').replace(/^-0(?=\.)/, '-'));
const plusTone = (v: number | null): 'good' | 'bad' | null => (v === null ? null : v >= 115 ? 'good' : v < 85 ? 'bad' : null);
import {
  formatBirthDateDisplay,
  getCareerCurrentIsoDate,
  resolveAgeAtDate,
} from '../engine/ageEngine';
import {
  formatMilitaryStatusLabel,
  formatThrowsBatsKorean,
  getMilitaryBadgeToneClass,
  isMilitaryServing,
  resolveDisplayMilitaryStatus,
} from '../engine/militaryEngine';
import {
  formatCompactPlayerPosition,
} from '../engine/positionEngine';
import { checkDevelopmentalConversionEligibility } from '../engine/developmentalEngine';
import {
  convertDevelopmentalPlayer,
  releaseDevelopmentalPlayer,
  switchTwoWayPlayerRole,
  toggleTwoWayAutoDualMode,
} from '../engine/transactions';
import {
  dispatchScoutForPlayer,
  getScoutedRatingDisplay,
  SCOUT_DISPATCH_COST_BILLION,
} from '../engine/scoutingFogEngine';
import { BatterStats, CareerSave, PitcherStats, Player } from '../types/kbo';
import { CountryFlag, NationalityBadge } from './CountryFlag';
import { MlbTeamLogo } from './MlbTeamLogo';
import { OotpRatingsPanel } from './OotpRatingsPanel';
import {
  BatterSprayChart,
  extractPlayerRadarAxes,
  PitcherMovementChart,
  ScoutingRadarChart,
} from './PlayerVisualCharts';
import { PlayerCategoryTag } from './PlayerCategoryTag';
import { PlayerPortrait } from './PlayerPortrait';
import { PlayerHandednessBadge } from './PlayerStatusCompact';
import { FuturesTeamLogo, TeamLogo } from './TeamLogo';

interface PlayerDetailModalProps {
  career: CareerSave;
  playerId: string | null;
  fogOfWarScouting?: boolean;
  onClose: () => void;
  onUpdateCareer?: (next: CareerSave) => void;
  onComparePlayer?: (playerId: string) => void;
  /** 우리 구단 선수 — 선수단 화면의 관리 카드(면담·엔트리 이동·투타겸업)로 이동 */
  onManagePlayer?: (playerId: string) => void;
}

export const PlayerDetailModal: React.FC<PlayerDetailModalProps> = ({
  career,
  playerId,
  fogOfWarScouting = false,
  onClose,
  onUpdateCareer,
  onComparePlayer,
  onManagePlayer,
}) => {
  const [scoutNotice, setScoutNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [editingNumber, setEditingNumber] = useState(false);
  const [numberInput, setNumberInput] = useState('');
  const [confirmDevRelease, setConfirmDevRelease] = useState(false);

  useEffect(() => {
    setScoutNotice(null);
    setEditingNumber(false);
    setNumberInput('');
    setConfirmDevRelease(false);
  }, [playerId]);
  useEffect(() => {
    if (!playerId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playerId, onClose]);

  if (!playerId) return null;
  const player: Player | undefined = career.players[playerId];
  if (!player) return null;

  const teamInfo = KBO_TEAMS[player.teamId];
  // 선수별 트레이드 히스토리 (기존 이력 데이터로 재구성 · 표시 전용)
  const tradeHistory = buildPlayerTradeHistory(career, player);
  const teamState = career.teams[player.teamId];
  const lineupIdx = teamState?.lineupOrder.indexOf(player.id) ?? -1;
  const assignedPos =
    lineupIdx >= 0 ? teamState.lineupPositions[player.id] ?? player.position : player.position;
  const rotIdx = teamState?.rotationOrder.indexOf(player.id) ?? -1;
  const onNationalDuty = isPlayerOnNationalTeamDuty(player, career.gamesPlayed);
  const natDisplay = getNationalityDisplay(player.nationality ?? '한국');
  const retireAlert = getPlayerRetirementAlert(player);
  const expiryAlert = getPlayerContractExpiryAlert(career, player);
  const liveCareer = getLiveCareerStats(player);
  const tradeVal = computePlayerTradeValue(player);
  const faQual = computeFaQualification(career, player);
  const agent = player.agent ?? buildPlayerAgent(player);
  const pitchRep =
    player.role === '투수' || player.isTwoWay
      ? (player.pitchRepertoire ?? buildPitchRepertoire(player))
      : null;
  const batProf =
    player.role === '타자' || player.isTwoWay
      ? (player.battingProfile ?? buildBattingProfile(player))
      : null;

  const playerGrowthLogs = (career.growthLogs ?? [])
    .filter((g) => g.playerId === player.id)
    .slice(-6)
    .reverse();

  const contractSummary =
    player.contract.currency === 'USD'
      ? `${player.contract.years}년 총액 $${player.contract.totalValue.toLocaleString()} (${
          player.contract.startSeason ?? career.season
        }~${player.contract.endSeason ?? career.season}시즌)`
      : formatKrwContractSummary({
          years: player.contract.years,
          totalBillion: player.contract.totalValue,
          annualSalaryBillion: player.contract.annualSalary,
          signingBonusBillion: player.contract.signingBonus,
          incentiveTotalBillion: player.contract.incentiveTotalBillion,
          startSeason: player.contract.startSeason ?? career.season,
        });

  const militaryStatus = resolveDisplayMilitaryStatus(player);
  const militaryLabel = formatMilitaryStatusLabel(militaryStatus, player.category);
  const militaryBadgeTone = getMilitaryBadgeToneClass(militaryStatus);
  const isServingSangmu = isMilitaryServing(player.militaryStatus);
  const displayAge =
    player.rosterTier === '은퇴'
      ? player.age
      : resolveAgeAtDate(player, getCareerCurrentIsoDate(career));
  const birthDateDisplay = formatBirthDateDisplay(player.birthDate);

  const fs = player.futuresStats;
  const isAutoDual = isTwoWayAutoDual(player);
  const bStats: BatterStats | null = player.isTwoWay
    ? (getPlayerSeasonBatterStats(player) ?? emptyBatterStats(false))
    : player.role === '타자'
      ? (player.stats as BatterStats)
      : null;
  const pStats: PitcherStats | null = player.isTwoWay
    ? (getPlayerSeasonPitcherStats(player) ?? emptyPitcherStats(false))
    : player.role === '투수'
      ? (player.stats as PitcherStats)
      : null;
  const scoutView = getScoutedRatingDisplay(career, player, fogOfWarScouting);
  // 세이버 지표 (리그 평균 = 현재 시즌 전체 1군 성적)
  const saberEnv = computeSaberLeagueEnv(career.players);
  const bSaber = bStats && (bStats.PA ?? 0) > 0 ? computeBatterSaber(bStats, saberEnv) : null;
  const pSaber = pStats && (pStats.outs ?? 0) > 0 ? computePitcherSaber(pStats, saberEnv) : null;

  const handleDispatchScout = () => {
    if (!onUpdateCareer) return;
    try {
      const { nextCareer, message } = dispatchScoutForPlayer(career, player.id);
      onUpdateCareer(nextCareer);
      setScoutNotice({ type: 'ok', text: message });
    } catch (err) {
      setScoutNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '스카우트 파견 오류',
      });
    }
  };

  const canEditUniformNumber =
    Boolean(onUpdateCareer) &&
    player.teamId === career.playerTeamId &&
    player.rosterTier !== '은퇴' &&
    player.rosterTier !== '해외이적' &&
    player.rosterTier !== 'FA' &&
    player.rosterTier !== '제외후보';

  const availableUniformNums = canEditUniformNumber && editingNumber
    ? getAvailableUniformNumbers(career, player.id)
    : [];

  const handleSaveUniformNumber = (targetNum: number) => {
    if (!onUpdateCareer) return;
    try {
      const { nextCareer } = changePlayerUniformNumber(career, player.id, targetNum);
      onUpdateCareer(nextCareer);
      setEditingNumber(false);
      setScoutNotice({
        type: 'ok',
        text: `${player.name} 선수의 등번호를 #${targetNum}번으로 변경했습니다.`,
      });
    } catch (err) {
      setScoutNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '등번호 변경 오류',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        {/* 모바일: 버튼 줄을 맨 위로 분리해 프로필이 전체 폭을 쓰고, 헤더 높이를 제한해 아래 능력치·성적이 바로 보이게 함 */}
        <div className="px-3 py-3 sm:px-5 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 sm:gap-3 max-h-[42vh] overflow-y-auto sm:max-h-none sm:overflow-visible shrink-0">
          <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 w-full sm:w-auto order-2 sm:order-none">
            <PlayerPortrait player={player} season={career.season} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {player.uniformNumber !== undefined && (
                  <span className="font-mono-stats text-sm font-extrabold text-orange-600 dark:text-orange-400">
                    #{player.uniformNumber}
                  </span>
                )}
                {canEditUniformNumber && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNumber((v) => !v);
                      setNumberInput(String(player.uniformNumber ?? ''));
                    }}
                    className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-orange-500 text-slate-600 dark:text-slate-300 cursor-pointer"
                    title="우리 구단 선수의 등번호를 빈 번호로 자유 변경 (영구결번·중복 자동 차단)"
                  >
                    {editingNumber ? '취소' : '등번호 변경'}
                  </button>
                )}
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white truncate">
                  {player.name}
                </h2>
                <PlayerCategoryTag category={player.category} />
                <NationalityBadge
                  nationality={natDisplay.label}
                  size="sm"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200 px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800"
                />
                {retireAlert && (
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                      retireAlert.level === '은퇴 유력'
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {retireAlert.level} ({retireAlert.probabilityPct}%)
                  </span>
                )}
                {expiryAlert && expiryAlert.kind !== '연봉 재계약 예정' && (
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                      expiryAlert.kind === 'FA 자격 만료'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40'
                        : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/40'
                    }`}
                  >
                    {expiryAlert.kind === 'FA 자격 만료'
                      ? `FA ${expiryAlert.faGrade} 만료 예정`
                      : '외국인 계약 만료 예정'}
                  </span>
                )}
                {canEditUniformNumber && player.category === '국내' && player.rosterTier !== '육성' && (() => {
                  const blockIds = (career.tradeBlock?.playerIds ?? []).filter((id) => {
                    const pl = career.players[id];
                    return Boolean(
                      pl &&
                        pl.teamId === career.playerTeamId &&
                        pl.rosterTier !== '은퇴' &&
                        pl.rosterTier !== '해외이적' &&
                        pl.rosterTier !== 'FA' &&
                        pl.rosterTier !== '제외후보'
                    );
                  });
                  const isOnBlock = blockIds.includes(player.id);
                  const ineligible = isOnBlock ? null : getTradeBlockIneligibilityReason(career, player);
                  const isFull = !isOnBlock && blockIds.length >= MAX_TRADE_BLOCK_PLAYERS;
                  const disabled = !isOnBlock && (Boolean(ineligible) || isFull);
                  return (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        if (!onUpdateCareer) return;
                        try {
                          const { nextCareer, added } = togglePlayerOnTradeBlock(career, player.id);
                          onUpdateCareer(nextCareer);
                          setScoutNotice({
                            type: 'ok',
                            text: added
                              ? `${player.name} 선수를 트레이드 블록(${(nextCareer.tradeBlock?.playerIds ?? []).length}/${MAX_TRADE_BLOCK_PLAYERS}명)에 등록했습니다.`
                              : `${player.name} 선수를 트레이드 블록에서 제외했습니다.`,
                          });
                        } catch (err) {
                          setScoutNotice({
                            type: 'err',
                            text: err instanceof Error ? err.message : '트레이드 블록 설정 오류',
                          });
                        }
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-flex items-center gap-1 ${
                        isOnBlock
                          ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700 cursor-pointer'
                          : disabled
                          ? 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                          : 'border-indigo-500/50 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer'
                      }`}
                      title={
                        isOnBlock
                          ? '트레이드 블록 등록 중 — 클릭하여 제외'
                          : ineligible ??
                            (isFull
                              ? `트레이드 블록 정원(${MAX_TRADE_BLOCK_PLAYERS}명) 초과`
                              : '트레이드 블록에 바로 등록하여 타 구단 오퍼를 받습니다.')
                      }
                    >
                      <ArrowLeftRight className="w-2.5 h-2.5" />
                      <span>
                        {isOnBlock
                          ? '트레이드 블록 ✓'
                          : `트레이드 블록 (${blockIds.length}/${MAX_TRADE_BLOCK_PLAYERS})`}
                      </span>
                    </button>
                  );
                })()}
                {canEditUniformNumber && player.category === '국내' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!onUpdateCareer) return;
                      try {
                        const { nextCareer, blocked, prunedOffersCount } = togglePlayerTradeBlocked(
                          career,
                          player.id
                        );
                        onUpdateCareer(nextCareer);
                        setScoutNotice({
                          type: 'ok',
                          text: blocked
                            ? `${player.name} 선수를 트레이드 불가로 설정했습니다.${
                                prunedOffersCount > 0
                                  ? ` (관련 타 구단 트레이드 제안 ${prunedOffersCount}건 자동 만료)`
                                  : ''
                              }`
                            : `${player.name} 선수의 트레이드 불가 설정을 해제했습니다.`,
                        });
                      } catch (err) {
                        setScoutNotice({
                          type: 'err',
                          text: err instanceof Error ? err.message : '트레이드 불가 설정 오류',
                        });
                      }
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                      player.userTradeBlocked
                        ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
                        : 'border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    }`}
                    title="트레이드 불가로 설정하면 트레이드 대상 및 타 구단 AI 트레이드 제안에서 완전히 제외됩니다."
                  >
                    <Lock className="w-2.5 h-2.5" />
                    <span>{player.userTradeBlocked ? '트레이드 불가 ✓' : '트레이드 불가 설정'}</span>
                  </button>
                )}
                {player.rosterTier === '육성' && (
                  <>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                      육성선수
                    </span>
                    {onUpdateCareer && player.teamId === career.playerTeamId && !isMilitaryServing(player.militaryStatus) && (() => {
                      const audit = checkDevelopmentalConversionEligibility(
                        career,
                        player.id,
                        career.playerTeamId
                      );
                      return (
                        <>
                          <button
                            type="button"
                            disabled={!audit.eligible}
                            title={
                              audit.eligible
                                ? `정식선수(2군)로 전환합니다. (${audit.draftAuditNote})`
                                : audit.reasons.join(' / ')
                            }
                            onClick={() => {
                              try {
                                const next = convertDevelopmentalPlayer(career, player.id);
                                onUpdateCareer(next);
                                const conv = next.players[player.id];
                                setScoutNotice({
                                  type: 'ok',
                                  text: `${player.name} 선수를 정식선수(2군 · #${conv?.uniformNumber ?? '-'})로 전환했습니다.`,
                                });
                              } catch (err) {
                                setScoutNotice({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : '정식선수 전환 오류',
                                });
                              }
                            }}
                            className={`text-[11px] font-bold px-2 py-0.5 rounded transition-colors ${
                              audit.eligible
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            정식선수 전환
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!confirmDevRelease) {
                                setConfirmDevRelease(true);
                                return;
                              }
                              try {
                                const { nextCareer } = releaseDevelopmentalPlayer(career, player.id);
                                onUpdateCareer(nextCareer);
                                setConfirmDevRelease(false);
                                setScoutNotice({
                                  type: 'ok',
                                  text: `${player.name} 육성선수를 위약금 없이 자유 방출했습니다.`,
                                });
                              } catch (err) {
                                setScoutNotice({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : '육성선수 방출 오류',
                                });
                              }
                            }}
                            onBlur={() => setConfirmDevRelease(false)}
                            title="육성선수 위약금 없이 자유 방출"
                            className={`text-[11px] font-bold px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                              confirmDevRelease
                                ? 'bg-rose-600 border-rose-600 text-white'
                                : 'border-rose-400/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            }`}
                          >
                            {confirmDevRelease ? '방출 확인?' : '자유 방출'}
                          </button>
                        </>
                      );
                    })()}
                  </>
                )}
                {player.isTwoWay && (
                  <span
                    className={`text-[11px] font-extrabold px-2 py-0.5 rounded text-white shadow-sm ${
                      isAutoDual
                        ? 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500'
                        : 'bg-slate-600'
                    }`}
                    title={
                      isAutoDual
                        ? '투타 겸업 활성 — 1군 등록 시 선발 등판일엔 투수+지명타자, 비등판일엔 라인업에 배치하면 타자로 출전 (벤치에 두면 휴식)'
                        : `${player.role} 단일 역할 모드 — 투타 겸업을 켜면 투구·타격 동시 출전이 가능합니다`
                    }
                  >
                    {isAutoDual ? '투타 겸업' : player.role}
                  </span>
                )}
                {(() => {
                  const breakoutBadge = getBreakoutStatusBadge(player);
                  if (!breakoutBadge) return null;
                  return (
                    <span
                      className={`text-[11px] font-extrabold px-2 py-0.5 rounded border shadow-sm ${
                        breakoutBadge.tone === 'amber'
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                          : 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/40'
                      }`}
                      title={
                        scoutView.isFogged
                          ? '리그 주목 급성장 선수 (정밀 스카우팅 후 상세 변화 확인)'
                          : breakoutBadge.sublabel
                      }
                    >
                      {breakoutBadge.label}
                    </span>
                  );
                })()}
                {player.isTwoWay &&
                  onUpdateCareer &&
                  player.teamId === career.playerTeamId &&
                  player.rosterTier !== '은퇴' &&
                  player.rosterTier !== '해외이적' &&
                  player.rosterTier !== 'FA' &&
                  player.rosterTier !== '제외후보' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onUpdateCareer(toggleTwoWayAutoDualMode(career, player.id))}
                      className={`text-[11px] font-bold px-2 py-0.5 rounded border transition-colors ${
                        isAutoDual
                          ? 'border-amber-500/60 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200'
                          : 'border-emerald-500/60 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                      }`}
                      title="투타 겸업을 켜거나 끕니다. 켜면 1군에서 선발 등판일 투수+DH, 비등판일에는 라인업에 배치한 경우에만 타자로 출전합니다."
                    >
                      {isAutoDual ? '투타 겸업 OFF' : '투타 겸업 ON'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateCareer(switchTwoWayPlayerRole(career, player.id))}
                      className="text-[11px] font-bold px-2 py-0.5 rounded border border-violet-500/50 bg-violet-500/10 hover:bg-violet-500/20 text-violet-700 dark:text-violet-300 transition-colors"
                      title="기본 등록 슬롯(투수 로테이션 ↔ 야수 라인업)을 전환합니다 (양면 기록 보존)"
                    >
                      {player.role === '투수' ? '주 슬롯: 타자(RF)로 전환' : '주 슬롯: 투수(SP)로 전환'}
                    </button>
                  </>
                )}
                {player.rosterTier === '은퇴' && (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-600 text-white">
                    은퇴
                  </span>
                )}
                {player.rosterTier === '해외이적' && (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                    해외이적
                  </span>
                )}
                {player.releasedAfter2026 && player.rosterTier === 'FA' ? (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40">
                    방출 (자유계약)
                  </span>
                ) : player.rosterTier === 'FA' ? (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                    FA (자유계약)
                  </span>
                ) : null}
                {player.isOneClubMan && (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40">
                    원클럽맨
                  </span>
                )}
                {(() => {
                  const fTier = evaluateFranchiseStar(career, player).tier;
                  if (fTier === '일반') return null;
                  return (
                    <span
                      className={`text-[11px] font-bold px-1.5 py-0.5 rounded border ${
                        fTier === '레전드'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                          : fTier === '핵심 프랜차이즈'
                          ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/40'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {fTier === '레전드' || fTier === '핵심 프랜차이즈' ? `★ ${fTier}` : fTier}
                    </span>
                  );
                })()}
                {teamState?.leadership?.captainPlayerId === player.id && (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-sky-600 text-white">
                    주장
                  </span>
                )}
                {teamState?.leadership?.actingCaptainPlayerId === player.id && (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/40">
                    임시주장
                  </span>
                )}
                {player.rehabGamesLeft && player.rehabGamesLeft > 0 ? (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                    재활 진행 중 (잔여 {player.rehabGamesLeft}G)
                  </span>
                ) : null}
                {player.lastSeasonAwards && player.lastSeasonAwards.length > 0 && (
                  <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                    {player.lastSeasonAwards.join(' · ')} 수상
                  </span>
                )}
                {player.allStarSelections && player.allStarSelections.length > 0 && (
                  <span
                    className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40"
                    title={`KBO 올스타 선정 시즌: ${player.allStarSelections.join(', ')}`}
                  >
                    ★ 올스타 {player.allStarSelections.length}회
                  </span>
                )}
                {onNationalDuty && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white">
                    <CountryFlag nationality="한국" size="xs" />
                    국대 소집중 (R{player.nationalTeamDuty?.endRound} 복귀)
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {player.releasedAfter2026 && player.rosterTier === 'FA'
                    ? `무소속 · 전 ${teamInfo?.shortName ?? player.teamId} (방출)`
                    : player.rosterTier === 'FA'
                      ? `FA · 전 ${KBO_TEAMS[player.formerTeamId ?? player.teamId]?.name ?? teamInfo?.name ?? player.teamId}`
                      : player.rosterTier === '은퇴'
                        ? `은퇴 · 최종 ${teamInfo?.name ?? player.teamId}`
                        : player.rosterTier === '해외이적'
                          ? `해외이적 · 전 ${KBO_TEAMS[player.formerTeamId ?? player.teamId]?.name ?? teamInfo?.name ?? player.teamId}`
                          : (teamInfo?.name ?? player.teamId)}
                </span>
                <span>·</span>
                <span>
                  {formatCompactPlayerPosition(player)}
                  {assignedPos !== player.position ? ` (현재 ${assignedPos} 출전)` : ''}
                  {lineupIdx >= 0 ? ` · ${lineupIdx + 1}번 타자` : ''}
                  {rotIdx >= 0 ? ` · ${rotIdx + 1}선발` : ''}
                </span>
                <PlayerHandednessBadge player={player} showFull />
                <span>·</span>
                <span className="font-mono-stats">
                  만 {displayAge}세{player.birthYear ? ` (${player.birthYear}년생)` : ''} · {player.rosterTier} ·{' '}
                  {player.serviceYears <= 0 ? '신인' : `연차 ${player.serviceYears}년`}
                </span>
                {player.kboOfficialId && (
                  <>
                    <span>·</span>
                    <span className="font-mono-stats text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                      KBO ID {player.kboOfficialId}
                    </span>
                  </>
                )}
                {player.permanentId && (
                  <>
                    <span>·</span>
                    <span className="font-mono-stats text-[11px] text-slate-500 dark:text-slate-400">
                      고유 ID {player.permanentId}
                    </span>
                  </>
                )}
              </div>

              {player.previousLeagueClub && (
                <div className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/30 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  <Globe2 className="w-3 h-3 shrink-0" />
                  <span>직전 소속: {player.previousLeagueClub}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end order-1 sm:order-none">
            {onManagePlayer &&
              player.teamId === career.playerTeamId &&
              !['FA', '은퇴', '해외이적', '제외후보'].includes(player.rosterTier) && (
                <button
                  type="button"
                  data-testid="player-detail-manage"
                  onClick={() => onManagePlayer(player.id)}
                  className="px-2.5 py-1.5 rounded text-xs font-bold border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 transition cursor-pointer"
                  title="선수 면담·1군/2군 이동·투타 겸업 설정 등 선수단 관리 카드 열기"
                >
                  <span>선수 관리</span>
                </button>
              )}
            {onComparePlayer && player.rosterTier !== '은퇴' && player.rosterTier !== '해외이적' && (
              <button
                type="button"
                onClick={() => onComparePlayer(player.id)}
                className="px-2.5 py-1.5 rounded text-xs font-bold border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-orange-700 dark:text-orange-300 inline-flex items-center gap-1 transition cursor-pointer"
                title="다른 선수와 OVR·세부 능력치·시즌 성적을 1:1 비교"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>1:1 비교</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-3 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {editingNumber && canEditUniformNumber && (
            <div className="p-3 rounded-lg border border-orange-500/40 bg-orange-50/60 dark:bg-orange-950/20 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-orange-800 dark:text-orange-300">
                  등번호 변경 ({player.rosterTier === '육성' ? '육성 100~149번' : '정식 0~99번'} · 영구결번/사용 중 자동 제외)
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={player.rosterTier === '육성' ? 100 : 0}
                    max={player.rosterTier === '육성' ? 149 : 99}
                    value={numberInput}
                    onChange={(e) => setNumberInput(e.target.value)}
                    className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats text-xs"
                    placeholder="번호"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (numberInput.trim() === '') return;
                      handleSaveUniformNumber(Number(numberInput));
                    }}
                    className="px-2.5 py-1 rounded bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold cursor-pointer"
                  >
                    적용
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-slate-500 mr-1">추천 빈 번호:</span>
                {availableUniformNums.slice(0, 14).map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleSaveUniformNumber(num)}
                    className="px-2 py-0.5 rounded text-[11px] font-mono-stats font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-orange-600 hover:text-white hover:border-orange-600 transition cursor-pointer"
                  >
                    #{num}
                  </button>
                ))}
              </div>
            </div>
          )}

          {scoutNotice && (
            <div
              className={`px-3 py-2 rounded border text-xs font-semibold ${
                scoutNotice.type === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {scoutNotice.text}
            </div>
          )}

          {/* Top KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
                <span>능력치 / 잠재력</span>
                {scoutView.isFogged && (
                  <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                    정확도 {scoutView.accuracyPct}%
                  </span>
                )}
              </div>
              <div
                className={`text-base font-extrabold font-mono-stats mt-0.5 ${
                  scoutView.isFogged
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-orange-600 dark:text-orange-400'
                }`}
              >
                {scoutView.ovrText}{' '}
                <span className="text-xs font-semibold text-slate-500">/ {scoutView.potText}</span>
              </div>
              {scoutView.isFogged ? (
                <div className="mt-1 flex items-center justify-between gap-1">
                  <span className="text-[10px] text-amber-700 dark:text-amber-300 truncate">
                    {scoutView.statusLabel}
                  </span>
                  {onUpdateCareer && (
                    <button
                      type="button"
                      onClick={handleDispatchScout}
                      className="px-1.5 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                    >
                      파견 {SCOUT_DISPATCH_COST_BILLION}억
                    </button>
                  )}
                </div>
              ) : (
                <div className="text-[10px] text-slate-400 mt-0.5">
                  성장잠재 +{Math.max(0, player.potential - player.ability)}
                  {fogOfWarScouting && player.teamId !== career.playerTeamId && (
                    <span className="ml-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                      · 스카우트 완료
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500">컨디션 · 피로 · 사기</div>
              <div className="text-base font-extrabold font-mono-stats mt-0.5">
                <span
                  className={
                    player.form >= 2
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : player.form <= -2
                      ? 'text-rose-600 dark:text-rose-400'
                      : ''
                  }
                >
                  {player.form >= 0 ? `+${player.form}` : player.form}
                </span>
                <span className="text-xs font-normal text-slate-500 ml-1.5">
                  피로 {player.fatigue}%
                </span>
              </div>
              {(() => {
                const disScore = getPlayerDissatisfaction(player);
                const disLevel = getDissatisfactionLevel(disScore);
                const disColor =
                  disScore >= 80
                    ? 'text-rose-600 dark:text-rose-400'
                    : disScore >= 60
                    ? 'text-orange-600 dark:text-orange-400'
                    : disScore >= 40
                    ? 'text-amber-600 dark:text-amber-400'
                    : disScore >= 20
                    ? 'text-slate-600 dark:text-slate-300'
                    : 'text-emerald-600 dark:text-emerald-400';
                return (
                  <div className="text-[10px] mt-0.5 font-mono-stats flex flex-wrap items-center gap-1">
                    <span className={`font-bold ${disColor}`}>
                      불만도 {disScore}/100 ({disLevel})
                    </span>
                    {player.kboAdaptation !== undefined && (
                      <span className="text-slate-400">· 적응 {player.kboAdaptation}%</span>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <Briefcase className="w-3 h-3" />
                <span>계약 · 입단 구분</span>
              </div>
              <div className="font-bold text-slate-900 dark:text-white mt-0.5 leading-snug">
                {player.contract.status} ({player.contract.yearsRemaining}년 잔여)
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 truncate" title={player.acquisitionInfo?.label}>
                {player.acquisitionInfo?.label ?? '정식 지명'}
              </div>
            </div>

            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <Shield className="w-3 h-3" />
                <span>병역 · 상태</span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${militaryBadgeTone}`}
                  title={player.militaryNote ?? militaryLabel}
                >
                  {militaryLabel}
                </span>
                {player.injury && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white">
                    부상 ({player.injury.daysRemaining}일 남음)
                  </span>
                )}
                {player.rehabGamesLeft && player.rehabGamesLeft > 0 ? (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40">
                    2군 재활 잔여 {player.rehabGamesLeft}G
                  </span>
                ) : null}
              </div>
              {player.militaryNote && (
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                  {player.militaryNote}
                </div>
              )}
              {isServingSangmu && (player.militaryDischargeDate || player.militaryReturnSeason) && (
                <div className="text-[10px] text-blue-600 dark:text-blue-400 font-mono-stats mt-0.5">
                  {player.militaryDischargeDate
                    ? `${player.militaryDischargeDate} 전역 예정`
                    : `${player.militaryReturnSeason}시즌 R${player.militaryReturnRound ?? 62} 전역`}
                </div>
              )}
            </div>
          </div>

          {/* 신인왕 공식 자격 여부 배너 (시즌 개막 시 자동 판정 · 입단 6년 차 이내 · 이전 1군 ≤30IP/≤60PA · 비해외파 · 기수상 제외 · 나이 무관) */}
          {player.rosterTier !== '은퇴' && player.rosterTier !== '해외이적' && player.rosterTier !== '제외후보' && (() => {
            const royElig =
              player.rookieEligibility?.season === career.season
                ? player.rookieEligibility
                : evaluateOpeningDayRookieEligibility(player, career.season, career);
            return (
              <div
                data-testid="rookie-eligibility-banner"
                className={`px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                  royElig.eligible
                    ? 'border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {royElig.eligible && <KboRoyTrophyIcon size="xs" />}
                  <span
                    className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] shrink-0 ${
                      royElig.eligible
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {royElig.eligible
                      ? `${career.season} 신인왕 자격 보유`
                      : `${career.season} 신인왕 자격 없음`}
                  </span>
                  <span className="truncate font-semibold">{royElig.reason}</span>
                </div>
                <span className="font-mono-stats text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                  기준: 입단 6년 차 이내 · 이전 1군 ≤30IP/≤60PA · 당해·퓨처스 제외 · 나이 무관
                </span>
              </div>
            );
          })()}

          {/* OOTP 스타일 6탭 세부 능력치 패널 (타격 · 투구 · 수비 · 주루 · 성향 · 성장 기록) */}
          {scoutView.isFogged ? (
            <div className="p-4 rounded-lg border border-amber-500/40 bg-amber-50/60 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                  리얼 스카우팅(안개) 모드 — 정밀 리포트 미확보 (추정 정확도 {scoutView.accuracyPct}%)
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  현재 추정 OVR <strong className="font-mono-stats">{scoutView.ovrText}</strong> · POT{' '}
                  <strong className="font-mono-stats">{scoutView.potText}</strong> ({scoutView.statusLabel}).
                  정밀 스카우트를 파견하면 정확한 OVR/POT와 세부능력치 6탭이 즉시 해금됩니다.
                </p>
              </div>
              {onUpdateCareer && (
                <button
                  type="button"
                  onClick={handleDispatchScout}
                  className="px-3 py-2 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shrink-0 cursor-pointer"
                >
                  정밀 스카우트 파견 ({SCOUT_DISPATCH_COST_BILLION}억 원)
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center justify-items-center">
                <ScoutingRadarChart
                  primaryAxes={extractPlayerRadarAxes(player)}
                  primaryLabel={player.name}
                  primaryColor={teamInfo.primaryColor}
                  title={player.role === '타자' ? '6툴 스카우팅 레이더' : '투구 프로필 레이더'}
                  size={206}
                />
                {player.role === '타자' ? (
                  <BatterSprayChart player={player} />
                ) : (
                  <PitcherMovementChart player={player} />
                )}
              </div>
              <OotpRatingsPanel
                career={career}
                player={player}
                batProf={batProf}
                pitchRep={pitchRep}
                playerGrowthLogs={playerGrowthLogs}
              />
            </>
          )}

          {/* 공식 확인 선수 기본 프로필 (생년월일 · 신장/체중 · 투타 · 출신학교 · 입단/드래프트 · 등번호) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 text-[11px]">
            <div>
              <span className="text-slate-400">생년월일: </span>
              <span className="font-mono-stats font-semibold text-slate-800 dark:text-slate-200">
                {birthDateDisplay}
              </span>
            </div>
            <div>
              <span className="text-slate-400">신장/체중: </span>
              <span className="font-mono-stats font-semibold text-slate-800 dark:text-slate-200">
                {player.heightCm && player.weightKg
                  ? `${player.heightCm}cm / ${player.weightKg}kg`
                  : '미확인'}
              </span>
            </div>
            <div>
              <span className="text-slate-400">투타: </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {formatThrowsBatsKorean(player.throws, player.bats, player)}
                {player.role === '투수' && player.pitchRepertoire?.armSlot && ` · ${player.pitchRepertoire.armSlot}`}
              </span>
            </div>
            <div>
              <span className="text-slate-400">출신학교: </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {player.school ?? '미확인'}
              </span>
            </div>
            <div>
              <span className="text-slate-400">입단·지명: </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {player.acquisitionInfo?.label ?? (player.draftYear ? `${player.draftYear}년 입단` : '미확인')}
              </span>
            </div>
            {player.debutYear && (
              <div>
                <span className="text-slate-400">1군 데뷔: </span>
                <span className="font-mono-stats font-semibold text-slate-800 dark:text-slate-200">{player.debutYear}년</span>
              </div>
            )}
            <div>
              <span className="text-slate-400">등번호 · 구분: </span>
              <span className="font-mono-stats font-semibold text-slate-800 dark:text-slate-200">
                {player.uniformNumber !== undefined ? `#${player.uniformNumber}` : '미확인'}
                {' · '}
                {player.originType === 'virtual' ? '가상 생성' : '실존 선수'}
              </span>
            </div>
          </div>

          {/* 선수 불만도(0~100) · 원인 · 재계약/트레이드 연동 상태 */}
          {(() => {
            const disScore = getPlayerDissatisfaction(player);
            const disLevel = getDissatisfactionLevel(disScore);
            const causes = player.activeDissatisfactionCauses ?? [];
            const resist = getReSignResistanceAssessment(career, player);
            const gate = canHoldPlayerMeeting(career, player);
            const barColor =
              disScore >= 80
                ? 'bg-rose-600'
                : disScore >= 60
                ? 'bg-orange-500'
                : disScore >= 40
                ? 'bg-amber-500'
                : disScore >= 20
                ? 'bg-slate-400'
                : 'bg-emerald-500';
            return (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    선수 불만도 평가 (주 1회 갱신)
                  </div>
                  <div className="font-mono-stats text-xs font-extrabold text-slate-900 dark:text-white">
                    {disScore} / 100 · {disLevel}
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className={`h-full ${barColor} transition-all`} style={{ width: `${disScore}%` }} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                  <span>
                    주요 원인:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {causes.length > 0 ? causes.join(' · ') : '특이 불만 없음'}
                    </strong>
                  </span>
                  {player.lastMeetingDate && (
                    <span className="font-mono-stats">
                      최근 면담: {player.lastMeetingDate}
                      {!gate.allowed && gate.daysRemaining > 0
                        ? ` (재면담 ${gate.daysRemaining}일 남음)`
                        : ''}
                    </span>
                  )}
                </div>
                {player.pendingMeetingFollowUp && (
                  <div className="text-[11px] text-indigo-700 dark:text-indigo-300">
                    면담 조치 추적 ({player.pendingMeetingFollowUp.action}):{' '}
                    {player.pendingMeetingFollowUp.resolved
                      ? player.pendingMeetingFollowUp.outcomeNote
                      : '실제 출전·계약 조치 결과를 검증 중입니다.'}
                  </div>
                )}
                {(disScore >= 80 || player.tradeRequested) && (
                  <div className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
                    {player.tradeRequested ? '트레이드 요청 중(자동 이적 없음 · 단장 최종 승인 필요) · ' : ''}
                    재계약 거부 위험 {resist.refusalRiskPct}% ({resist.loyaltyNote})
                  </div>
                )}
              </div>
            );
          })()}

          {/* Contract, YoY Salary Change, Team History & Sangmu Detail Strip */}
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-200">계약 조건 · 연봉 인상률</span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono-stats font-semibold text-slate-900 dark:text-white">
                  {contractSummary}
                </span>
                {player.contract.currency === 'KRW' && (() => {
                  const yoy = computeYoYSalaryChange(
                    player.contract.annualSalary,
                    player.previousAnnualSalary
                  );
                  const yoyClass =
                    yoy.direction === 'up'
                      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30'
                      : yoy.direction === 'down'
                      ? 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30'
                      : 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700';
                  return (
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-mono-stats font-bold ${yoyClass}`}
                      title={
                        player.previousAnnualSalary
                          ? `전년도 연봉 ${player.previousAnnualSalary.toFixed(2)}억 원 대비`
                          : '신규/기준 연봉'
                      }
                    >
                      전년 대비 {yoy.label}
                    </span>
                  );
                })()}
              </div>
            </div>
            {player.careerTeamHistory && player.careerTeamHistory.length > 0 && (() => {
              const mlbSeasons = countDistinctMlbSeasons(player.careerTeamHistory);
              return (
                <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-slate-600 dark:text-slate-300 shrink-0">
                      통산 소속팀
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {mlbSeasons > 0 && (
                        <span className="px-1.5 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-sky-800 dark:text-sky-300 text-[10px] font-bold font-mono-stats">
                          MLB 통산 {mlbSeasons}시즌
                        </span>
                      )}
                      {player.isOneClubMan && (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          원클럽맨 ({player.clubTenureSeasons ?? 1}시즌)
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {player.careerTeamHistory.map((h, idx) => {
                      const isNpb = isNpbHistoryEntry(h);
                      const isMlb = !isNpb && isMlbHistoryEntry(h);
                      const seasonRange =
                        h.toSeason === undefined
                          ? `${h.fromSeason}~현재`
                          : h.toSeason === h.fromSeason
                          ? `${h.fromSeason}`
                          : `${h.fromSeason}~${h.toSeason}`;
                      const cleanLabel = isMlb || isNpb
                        ? h.teamLabel
                            .replace(/\s*\((?:MLB|NPB)\)\s*$/i, '')
                            .replace(/^(?:MLB|NPB)\s+/i, '')
                        : h.teamLabel || h.teamId || '미상';

                      const transferTag =
                        h.transferDate && h.moveType && h.moveType !== '입단'
                          ? `${h.transferDate} ${h.moveType}`
                          : h.moveType && h.moveType !== '입단'
                            ? h.moveType
                            : undefined;
                      const detailTitle = [
                        `${cleanLabel} (${seasonRange})`,
                        transferTag,
                        h.endDate ? `종료 ${h.endDate}` : undefined,
                        h.note,
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      return (
                        <React.Fragment key={`${h.teamId ?? h.mlbTeamName ?? h.teamLabel}-${h.fromSeason}-${idx}`}>
                          {idx > 0 && <span className="text-slate-400 font-bold">→</span>}
                          {isNpb ? (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-500/45 bg-amber-500/10 dark:bg-amber-950/60 text-amber-900 dark:text-amber-100"
                              title={`NPB · ${detailTitle}`}
                            >
                              <MlbTeamLogo teamName={h.mlbTeamName ?? cleanLabel} size="xs" />
                              <span className="text-[9px] font-black tracking-tight px-1 py-px rounded bg-amber-600 text-white leading-none">
                                NPB
                              </span>
                              <span className="font-bold">{cleanLabel}</span>
                              <span className="font-mono-stats text-amber-700 dark:text-amber-300">
                                ({seasonRange})
                              </span>
                            </span>
                          ) : isMlb ? (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 dark:bg-sky-950/60 text-sky-900 dark:text-sky-100"
                              title={`MLB · ${detailTitle}`}
                            >
                              <MlbTeamLogo teamName={h.mlbTeamName ?? cleanLabel} size="xs" />
                              <span className="text-[9px] font-black tracking-tight px-1 py-px rounded bg-sky-700 text-white leading-none">
                                MLB
                              </span>
                              <span className="font-bold">{cleanLabel}</span>
                              <span className="font-mono-stats text-sky-700 dark:text-sky-300">
                                ({seasonRange})
                              </span>
                            </span>
                          ) : h.teamId ? (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200"
                              title={detailTitle}
                            >
                              <TeamLogo teamId={h.teamId} size="xs" />
                              <span className="font-semibold">{cleanLabel}</span>
                              <span className="font-mono-stats text-slate-600 dark:text-slate-400">
                                ({seasonRange})
                              </span>
                              {transferTag && (
                                <span className="text-[9px] font-mono-stats text-indigo-600 dark:text-indigo-300">
                                  · {transferTag}
                                </span>
                              )}
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-500/35 bg-emerald-500/10 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200"
                              title={detailTitle}
                            >
                              <span className="text-[9px] font-extrabold px-1 py-px rounded bg-emerald-700 text-white leading-none">
                                {h.league ?? '해외'}
                              </span>
                              <span className="font-semibold">{cleanLabel}</span>
                              <span className="font-mono-stats text-emerald-700 dark:text-emerald-300">
                                ({seasonRange})
                              </span>
                            </span>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
            {tradeHistory.length > 0 && (
              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5 text-[11px]" data-testid="player-trade-history">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-600 dark:text-slate-300">트레이드 히스토리</span>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">통산 {tradeHistory.length}회</span>
                </div>
                <div className="space-y-1.5">
                  {tradeHistory.map((t) => (
                    <div
                      key={t.key}
                      className="rounded-md border border-indigo-500/25 bg-indigo-500/5 dark:bg-indigo-950/30 px-2 py-1.5 space-y-1"
                    >
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono-stats text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                          {t.date ?? `${t.season}시즌`}
                        </span>
                        {t.fromTeamId ? <TeamLogo teamId={t.fromTeamId} size="xs" /> : null}
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{t.fromTeamLabel}</span>
                        <span className="text-slate-400 font-bold">→</span>
                        {t.toTeamId ? <TeamLogo teamId={t.toTeamId} size="xs" /> : null}
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{t.toTeamLabel}</span>
                        {t.isRealHistory && (
                          <span className="px-1 py-px rounded bg-slate-200 dark:bg-slate-700 text-[9px] font-bold text-slate-600 dark:text-slate-300">
                            실제 기록
                          </span>
                        )}
                      </div>
                      {t.receivedPlayers.length > 0 && (
                        <div className="text-slate-700 dark:text-slate-300">
                          <span className="font-bold text-slate-500 dark:text-slate-400">반대급부 ({t.fromTeamLabel} 영입): </span>
                          {t.receivedPlayers.map((r, i) => (
                            <span key={`${r.playerId ?? r.name}-${i}`}>
                              {i > 0 && ', '}
                              <span className="font-semibold">{r.name}</span>
                              {r.position && <span className="text-slate-500"> ({r.position})</span>}
                              {r.currentTeamId && r.currentTeamId !== t.fromTeamId && (
                                <span className="text-[10px] text-slate-500"> · 현 {KBO_TEAMS[r.currentTeamId]?.shortName ?? r.currentTeamId}</span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}
                      {t.movedTogether.length > 0 && (
                        <div className="text-slate-700 dark:text-slate-300">
                          <span className="font-bold text-slate-500 dark:text-slate-400">함께 이적: </span>
                          {t.movedTogether.map((r) => r.name + (r.position ? ` (${r.position})` : '')).join(', ')}
                        </div>
                      )}
                      {t.conditions.length > 0 && (
                        <div className="text-[10px] text-amber-700 dark:text-amber-300">조건: {t.conditions.join(' · ')}</div>
                      )}
                      {t.receivedPlayers.length === 0 && t.movedTogether.length === 0 && t.conditions.length === 0 && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {t.note ?? '상대 선수 기록 없음 (현금·지명권 또는 기록 이전 트레이드)'}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {(() => {
              const matchedOv = (career.amateurAndOverseas?.overseasPlayers ?? []).find(
                (ov) =>
                  ov.sourceKboPlayerId === player.id ||
                  (player.permanentId && ov.permanentId === player.permanentId) ||
                  (ov.name === player.name && player.birthYear && ov.birthYear === player.birthYear)
              );
              const ovRows = matchedOv
                ? [
                    ...(matchedOv.currentSeasonStats && matchedOv.currentSeasonStats.g > 0
                      ? [matchedOv.currentSeasonStats]
                      : []),
                    ...(matchedOv.seasonHistory ?? []).filter((h) => h.g > 0),
                  ].sort((a, b) => b.season - a.season)
                : [];
              if (!matchedOv || ovRows.length === 0) return null;
              return (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                      <Globe2 className="w-3.5 h-3.5" />
                      <span>MLB · 마이너리그 해외 성적 ({ovRows.length}기록)</span>
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono-stats">
                      {matchedOv.originCategory}
                    </span>
                  </div>
                  <div className="overflow-x-auto max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
                    <table className="w-full text-[10px] text-left font-mono-stats">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                        <tr>
                          <th className="py-1 px-2">연도</th>
                          <th className="py-1 px-2">리그 · 구단</th>
                          <th className="py-1 px-1.5 text-right">G</th>
                          {matchedOv.role === '타자' ? (
                            <>
                              <th className="py-1 px-1.5 text-right">AVG</th>
                              <th className="py-1 px-1.5 text-right">OBP</th>
                              <th className="py-1 px-1.5 text-right">OPS</th>
                              <th className="py-1 px-1.5 text-right">HR</th>
                              <th className="py-1 px-1.5 text-right">RBI</th>
                            </>
                          ) : (
                            <>
                              <th className="py-1 px-1.5 text-right">W-L</th>
                              <th className="py-1 px-1.5 text-right">IP</th>
                              <th className="py-1 px-1.5 text-right">ERA</th>
                              <th className="py-1 px-1.5 text-right">WHIP</th>
                              <th className="py-1 px-1.5 text-right">SO</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {ovRows.map((row, idx) => {
                          const lv = formatOverseasLeagueLabel(row.league);
                          return (
                            <tr key={`ov-hist-${row.season}-${lv}-${idx}`}>
                              <td className="py-1 px-2 font-bold text-slate-700 dark:text-slate-200">
                                {row.season}
                              </td>
                              <td className="py-1 px-2 font-sans whitespace-nowrap">
                                <span
                                  className={`px-1 py-px rounded text-[9px] font-extrabold font-mono-stats mr-1 ${
                                    lv === 'MLB'
                                      ? 'bg-sky-700 text-white'
                                      : lv === 'AAA'
                                      ? 'bg-indigo-600 text-white'
                                      : 'bg-slate-600 text-white'
                                  }`}
                                >
                                  {lv}
                                </span>
                                <span className="text-slate-600 dark:text-slate-300">{row.clubName}</span>
                              </td>
                              <td className="py-1 px-1.5 text-right">{row.g}</td>
                              {matchedOv.role === '타자' ? (
                                <>
                                  <td className="py-1 px-1.5 text-right">{(row.avg ?? 0).toFixed(3)}</td>
                                  <td className="py-1 px-1.5 text-right">{(row.obp ?? 0).toFixed(3)}</td>
                                  <td className="py-1 px-1.5 text-right font-bold">{(row.ops ?? 0).toFixed(3)}</td>
                                  <td className="py-1 px-1.5 text-right">{row.hr ?? 0}</td>
                                  <td className="py-1 px-1.5 text-right">{row.rbi ?? 0}</td>
                                </>
                              ) : (
                                <>
                                  <td className="py-1 px-1.5 text-right">
                                    {row.w ?? 0}-{row.l ?? 0}
                                  </td>
                                  <td className="py-1 px-1.5 text-right">{(row.ip ?? 0).toFixed(1)}</td>
                                  <td className="py-1 px-1.5 text-right font-bold">{(row.era ?? 0).toFixed(2)}</td>
                                  <td className="py-1 px-1.5 text-right">{(row.whip ?? 0).toFixed(2)}</td>
                                  <td className="py-1 px-1.5 text-right">{row.so ?? 0}</td>
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
            {player.awardHonors && player.awardHonors.length > 0 && (
              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5 text-[11px]">
                <div className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                  <span>KBO 공식 수상 경력 ({player.awardHonors.length}회)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {player.awardHonors.map((h, idx) => (
                    <span
                      key={`${h.season}-${h.awardType}-${h.label}-${idx}`}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${
                        h.awardType === 'MVP'
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : h.awardType === '신인왕'
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                          : 'border-yellow-500/50 bg-yellow-500/10 text-yellow-800 dark:text-yellow-300'
                      }`}
                      title={`${h.season} ${h.label} (${KBO_TEAMS[h.teamId].shortName}) · ${h.statSummary}`}
                    >
                      <span className="font-mono-stats">{h.season}</span>
                      <span>{h.label}</span>
                      {typeof h.normalizedScore === 'number' && (
                        <span className="font-mono-stats opacity-80">({h.normalizedScore.toFixed(1)}점)</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {player.uniformChangeNote && (
              <div className="text-[11px] text-sky-700 dark:text-sky-300 font-medium">
                등번호 변경 이력: {player.uniformChangeNote}
              </div>
            )}
            {player.lastSeasonAwards && player.lastSeasonAwards.length > 0 && (
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                개인 타이틀 수상 효과 ({player.lastSeasonAwards.join(', ')}):{' '}
                {player.lastSeasonAwards.includes('MVP')
                  ? '차기 연봉 요구 +22% · 구단 인기 상승'
                  : player.lastSeasonAwards.includes('신인왕')
                  ? '차기 연봉 요구 +20% · 프랜차이즈 잠재 보너스'
                  : '시장/트레이드 가치 +10% 상승'}
              </div>
            )}
            {player.contract.optionType && player.contract.optionType !== '없음' && (
              <div className="text-[11px] text-indigo-600 dark:text-indigo-400">
                옵션: {player.contract.optionType} (+1년 {player.contract.optionYearSalary ?? 0}억)
              </div>
            )}
            {player.contract.pendingExtension && (
              <div className="text-[11px] font-mono-stats text-indigo-700 dark:text-indigo-300 font-semibold bg-indigo-500/10 border border-indigo-500/30 rounded px-2 py-1">
                차기 연장 확정:{' '}
                {formatKrwContractSummary({
                  years: player.contract.pendingExtension.years,
                  totalBillion: player.contract.pendingExtension.totalValue,
                  annualSalaryBillion: player.contract.pendingExtension.annualSalary,
                  signingBonusBillion: player.contract.pendingExtension.signingBonus,
                  incentiveTotalBillion: player.contract.pendingExtension.incentiveTotalBillion,
                  startSeason: player.contract.pendingExtension.startSeason,
                })}
                {' · '}당해 {career.season}시즌 연봉 유지 후 {player.contract.pendingExtension.startSeason}시즌 발효
              </div>
            )}
            {player.contract.incentiveTarget && (
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                옵션(인센티브): {player.contract.incentiveTarget} (연 +{player.contract.incentiveBonusBillion ?? 0}억
                {player.contract.incentiveTotalBillion
                  ? ` · 총 ${player.contract.incentiveTotalBillion}억`
                  : ''}
                )
              </div>
            )}
            {player.injury && (
              <div className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                부상 내역: {player.injury.description} ({player.injury.severity}) — 잔여 {player.injury.daysRemaining}일 · 재활 진행도{' '}
                {player.injury.rehabProgress ?? 0}% ({player.injury.medicalClearance ?? '재활중'})
              </div>
            )}
            {isServingSangmu && (
              <div className="flex items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] text-blue-700 dark:text-blue-300">
                <FuturesTeamLogo teamId="상무" size="xs" />
                <span>
                  상무 피닉스 소속 퓨처스리그 복무 중 ({player.militaryEnlistDate ?? `${player.militaryEnlistedSeason ?? career.season}시즌`} 입대 →{' '}
                  {player.militaryDischargeDate ?? `${player.militaryReturnSeason}시즌 R${player.militaryReturnRound ?? 62}`} 원소속팀 {teamInfo?.shortName} 전역 복귀 예정)
                </span>
              </div>
            )}
            {/* v18/v19 통합 능력치 재평가 근거 · 변경 전/후 비교 · 세부 능력치 · 과거 성적 (스카우팅 안개 활성 타구단 미정찰 선수는 비공개) */}
            {player.v18Evaluation && !scoutView.isFogged && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold text-indigo-700 dark:text-indigo-300">
                    통합 능력치 평가 · 2024~2026 성적 반영
                  </span>
                  <span className="font-mono-stats text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">
                    {player.rebalanceMeta ? `${player.rebalanceMeta.tier} · ` : ''}
                    POT 범위: {player.ability}~{player.potential}
                  </span>
                </div>
                {player.rebalanceMeta && (
                  <div className="px-2.5 py-1.5 rounded border border-emerald-500/30 bg-emerald-500/5 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      재평가 비교: <strong className="font-mono-stats">OVR {player.rebalanceMeta.prevOvr} → {player.rebalanceMeta.newOvr}</strong>{' '}
                      <span className={player.rebalanceMeta.ovrDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-rose-600 dark:text-rose-400 font-bold'}>
                        ({player.rebalanceMeta.ovrDelta >= 0 ? `+${player.rebalanceMeta.ovrDelta}` : player.rebalanceMeta.ovrDelta})
                      </span>{' '}
                      · <strong className="font-mono-stats">POT {player.rebalanceMeta.prevPot} → {player.rebalanceMeta.newPot}</strong>{' '}
                      <span className={player.rebalanceMeta.potDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-rose-600 dark:text-rose-400 font-bold'}>
                        ({player.rebalanceMeta.potDelta >= 0 ? `+${player.rebalanceMeta.potDelta}` : player.rebalanceMeta.potDelta})
                      </span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{player.rebalanceMeta.reason}</span>
                  </div>
                )}
                {player.v18Ratings && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {player.role === '타자' && player.v18Ratings.batting ? (
                      <>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">컨택 <strong className="font-mono-stats">{player.v18Ratings.batting.contact}</strong></div>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">파워 <strong className="font-mono-stats">{player.v18Ratings.batting.power}</strong></div>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">선구안 <strong className="font-mono-stats">{player.v18Ratings.batting.discipline}</strong></div>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">주력 <strong className="font-mono-stats">{player.v18Ratings.batting.speed}</strong></div>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">수비 <strong className="font-mono-stats">{player.v18Ratings.batting.fielding}</strong></div>
                      </>
                    ) : player.v18Ratings.pitching ? (
                      <>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">구위 <strong className="font-mono-stats">{player.v18Ratings.pitching.stuff}</strong></div>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">제구 <strong className="font-mono-stats">{player.v18Ratings.pitching.control}</strong></div>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">피홈런억제 <strong className="font-mono-stats">{player.v18Ratings.pitching.hr_prevention}</strong></div>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">실점억제 <strong className="font-mono-stats">{player.v18Ratings.pitching.run_prevention}</strong></div>
                        <div className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800/70">체력 <strong className="font-mono-stats">{player.v18Ratings.pitching.stamina_proxy}</strong></div>
                      </>
                    ) : null}
                  </div>
                )}
                {player.verifiedFutures2026 && (
                  <div className="p-2 rounded border border-blue-500/30 bg-blue-500/5 text-[10px] space-y-0.5">
                    <div className="font-bold text-blue-700 dark:text-blue-300">
                      2026 퓨처스리그 공식 확인 성적 ({player.verifiedFutures2026.team ?? teamInfo?.shortName})
                    </div>
                    <div className="font-mono-stats text-slate-700 dark:text-slate-200">
                      {player.verifiedFutures2026.kind === 'pitching'
                        ? `${player.verifiedFutures2026.values.G ?? 0}G · ${player.verifiedFutures2026.values.W ?? 0}승 ${player.verifiedFutures2026.values.L ?? 0}패 · ERA ${(player.verifiedFutures2026.values.ERA ?? 0).toFixed(2)} · WHIP ${(player.verifiedFutures2026.values.WHIP ?? 0).toFixed(2)} · ${player.verifiedFutures2026.values.SO ?? 0}K`
                        : `${player.verifiedFutures2026.values.G ?? 0}G · AVG ${(player.verifiedFutures2026.values.AVG ?? 0).toFixed(3)} · ${player.verifiedFutures2026.values.H ?? 0}안타 · ${player.verifiedFutures2026.values.HR ?? 0}HR · OPS ${(player.verifiedFutures2026.values.OPS ?? 0).toFixed(3)}`}
                    </div>
                  </div>
                )}
              </div>
            )}
            {/* KBO 연도별 공식 성적 (2026 이전 공식 기록 + 2027, 2028, 2029... 매년 시즌 종료 시 자동 누적) */}
            {((player.historicalSeasons && player.historicalSeasons.length > 0) ||
              (player.twoWayAltHistoricalSeasons && player.twoWayAltHistoricalSeasons.length > 0)) && (() => {
              const allHistRows = [
                ...(player.historicalSeasons ?? []),
                ...(player.twoWayAltHistoricalSeasons ?? []),
              ];
              const sortRows = (rows: typeof allHistRows) =>
                [...rows].sort(
                  (a, b) => b.season - a.season || (b.stintOrder ?? 1) - (a.stintOrder ?? 1)
                );
              const isPitcherHistRow = (r: (typeof allHistRows)[number]) =>
                r.IP !== undefined || r.ERA !== undefined || r.W !== undefined;
              const isBatterHistRow = (r: (typeof allHistRows)[number]) =>
                r.AB !== undefined || r.AVG !== undefined || r.RBI !== undefined;

              const tables: Array<{ mode: '타자' | '투수'; title: string; rows: typeof allHistRows }> =
                player.isTwoWay
                  ? [
                      {
                        mode: '투수' as const,
                        title: '투구 연도별 기록',
                        rows: sortRows(allHistRows.filter(isPitcherHistRow)),
                      },
                      {
                        mode: '타자' as const,
                        title: '타격 연도별 기록',
                        rows: sortRows(allHistRows.filter(isBatterHistRow)),
                      },
                    ].filter((t) => t.rows.length > 0)
                  : [
                      {
                        mode: player.role,
                        title: '',
                        rows: sortRows(player.historicalSeasons ?? []),
                      },
                    ].filter((t) => t.rows.length > 0);

              if (tables.length === 0) return null;
              const totalDistinctSeasons = new Set(allHistRows.map((h) => h.season)).size;
              return (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    <span>
                      KBO 연도별 공식 성적 ({totalDistinctSeasons}시즌 · {allHistRows.length}건 보존 · 시즌 종료 시 매년 자동 기록)
                    </span>
                    {player.kboOfficialId && (
                      <span className="font-mono-stats text-blue-600 dark:text-blue-400">
                        KBO 공식 ID #{player.kboOfficialId}
                      </span>
                    )}
                  </div>
                  {tables.map((tbl) => {
                    const latestSeason = tbl.rows[0]?.season ?? 2026;
                    return (
                      <div key={tbl.mode} className="space-y-1">
                        {tbl.title && (
                          <div
                            className={`text-[10px] font-bold ${
                              tbl.mode === '투수'
                                ? 'text-sky-700 dark:text-sky-300'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            [{tbl.title}]
                          </div>
                        )}
                        <div className="overflow-x-auto max-h-52 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900">
                          <table className="w-full text-[10px] font-mono-stats text-right border-collapse">
                            <thead className="bg-slate-50 dark:bg-slate-800/90 sticky top-0 text-slate-500">
                              {tbl.mode === '타자' ? (
                                <tr>
                                  <th className="py-1 px-1.5 text-left">시즌</th>
                                  <th className="py-1 px-1.5 text-left font-sans">구단</th>
                                  <th className="py-1 px-1.5">G</th>
                                  <th className="py-1 px-1.5">AB</th>
                                  <th className="py-1 px-1.5">H</th>
                                  <th className="py-1 px-1.5">HR</th>
                                  <th className="py-1 px-1.5">RBI</th>
                                  <th className="py-1 px-1.5">R</th>
                                  <th className="py-1 px-1.5">SB</th>
                                  <th className="py-1 px-1.5">AVG</th>
                                  <th className="py-1 px-1.5">OPS</th>
                                </tr>
                              ) : (
                                <tr>
                                  <th className="py-1 px-1.5 text-left">시즌</th>
                                  <th className="py-1 px-1.5 text-left font-sans">구단</th>
                                  <th className="py-1 px-1.5">G</th>
                                  <th className="py-1 px-1.5">W</th>
                                  <th className="py-1 px-1.5">L</th>
                                  <th className="py-1 px-1.5">SV</th>
                                  <th className="py-1 px-1.5">HLD</th>
                                  <th className="py-1 px-1.5">IP</th>
                                  <th className="py-1 px-1.5">SO</th>
                                  <th className="py-1 px-1.5">ERA</th>
                                  <th className="py-1 px-1.5">WHIP</th>
                                </tr>
                              )}
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {tbl.rows.map((hs, idx) => (
                                <tr
                                  key={`${tbl.mode}-${hs.season}-${hs.team ?? ''}-${idx}`}
                                  className={
                                    hs.season === latestSeason
                                      ? 'bg-blue-50/60 dark:bg-blue-950/30 font-semibold'
                                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                                  }
                                >
                                  <td className="py-1 px-1.5 text-left font-bold text-slate-800 dark:text-slate-200">
                                    {hs.season}
                                  </td>
                                  <td
                                    className="py-1 px-1.5 text-left font-sans text-slate-600 dark:text-slate-300 whitespace-nowrap"
                                    title={hs.transferNote ?? undefined}
                                  >
                                    {(() => {
                                      if (hs.team) return hs.team;
                                      const matchedHist = (player.careerTeamHistory ?? []).find(
                                        (h) =>
                                          h.teamId &&
                                          h.fromSeason <= hs.season &&
                                          (h.toSeason === undefined || h.toSeason >= hs.season)
                                      );
                                      return matchedHist?.teamId
                                        ? KBO_TEAMS[matchedHist.teamId].shortName
                                        : '미확인';
                                    })()}
                                    {hs.transferNote && (
                                      <span
                                        className="ml-1 text-[9px] text-indigo-600 dark:text-indigo-400"
                                        title={hs.transferNote}
                                      >
                                        ⓘ
                                      </span>
                                    )}
                                  </td>
                                  {tbl.mode === '타자' ? (
                                    <>
                                      <td className="py-1 px-1.5">{hs.G ?? '-'}</td>
                                      <td className="py-1 px-1.5">{hs.AB ?? '-'}</td>
                                      <td className="py-1 px-1.5">{hs.H ?? '-'}</td>
                                      <td className="py-1 px-1.5 text-orange-600 dark:text-orange-400">
                                        {hs.HR ?? '-'}
                                      </td>
                                      <td className="py-1 px-1.5">{hs.RBI ?? '-'}</td>
                                      <td className="py-1 px-1.5">{hs.R ?? '-'}</td>
                                      <td className="py-1 px-1.5">{hs.SB ?? '-'}</td>
                                      <td className="py-1 px-1.5 font-bold">
                                        {typeof hs.AVG === 'number' && Number.isFinite(hs.AVG) ? hs.AVG.toFixed(3) : '-'}
                                      </td>
                                      <td className="py-1 px-1.5">
                                        {typeof hs.OPS === 'number' && Number.isFinite(hs.OPS) ? hs.OPS.toFixed(3) : '-'}
                                      </td>
                                    </>
                                  ) : (
                                    <>
                                      <td className="py-1 px-1.5">{hs.G ?? '-'}</td>
                                      <td className="py-1 px-1.5 text-orange-600 dark:text-orange-400">
                                        {hs.W ?? '-'}
                                      </td>
                                      <td className="py-1 px-1.5">{hs.L ?? '-'}</td>
                                      <td className="py-1 px-1.5">{hs.SV ?? '-'}</td>
                                      <td className="py-1 px-1.5">{hs.HLD ?? '-'}</td>
                                      <td className="py-1 px-1.5">{hs.IP ?? '-'}</td>
                                      <td className="py-1 px-1.5">{hs.SO ?? '-'}</td>
                                      <td className="py-1 px-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                                        {typeof hs.ERA === 'number' && Number.isFinite(hs.ERA) ? hs.ERA.toFixed(2) : '-'}
                                      </td>
                                      <td className="py-1 px-1.5">
                                        {typeof hs.WHIP === 'number' && Number.isFinite(hs.WHIP) ? hs.WHIP.toFixed(2) : '-'}
                                      </td>
                                    </>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* Deep Scouting Profile: Pitch Repertoire / Batting Splits / Trait / Agent / Market Value / FA / Overuse */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-1.5">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                <span>
                  {pitchRep && batProf
                    ? '투타겸업 구종 · 타구 스플릿'
                    : pitchRep
                      ? '구종 · 투구 패턴'
                      : '타구 성향 · 좌우 스플릿'}
                </span>
                <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                  특성: {scoutView.isFogged ? '미정찰' : (player.hiddenTrait ?? '꾸준함')}
                </span>
              </div>
              {scoutView.isFogged ? (
                <div className="text-[11px] text-amber-700 dark:text-amber-300">
                  스카우팅 안개 적용 중 — 정밀 스카우트 파견 후 구종·타구 스플릿·숨겨진 특성·잠재력 추세가 공개됩니다.
                </div>
              ) : (
                <>
                  {pitchRep && (
                    <div className="space-y-1">
                      <div className="font-mono-stats text-[11px] text-slate-700 dark:text-slate-300">
                        {pitchRep.throws} · 평균 {pitchRep.avgVelocityKmh}km/h (최고 {pitchRep.maxVelocityKmh}) · 제구 {pitchRep.command} · 변화구{' '}
                        {pitchRep.breakingSharpness}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono-stats">
                        {pitchRep.pitches.map((pt) => `${pt.name} ${pt.grade}(${pt.usagePct}%)`).join(' · ')}
                      </div>
                    </div>
                  )}
                  {batProf && (
                    <div className={`space-y-1 ${pitchRep ? 'pt-1.5 border-t border-slate-200/70 dark:border-slate-800/70' : ''}`}>
                      <div className="font-mono-stats text-[11px] text-slate-700 dark:text-slate-300">
                        {batProf.bats} · {batProf.sprayTendency} (당 {batProf.pullPct}% / 중 {batProf.centerPct}% / 밀 {batProf.oppoPct}%)
                      </div>
                      {batProf.avgExitVelocityKmh !== undefined && (
                        <div className="font-mono-stats text-[11px] text-orange-700 dark:text-orange-300 font-semibold">
                          타구속도 평균 {batProf.avgExitVelocityKmh}km/h (최고 {batProf.maxExitVelocityKmh}km/h) · 발사각 {batProf.launchAngleDeg}° · 배럴 {batProf.barrelPct}% · 강타 {batProf.hardHitPct}% · 주력 {batProf.sprintSpeedMs}m/s
                        </div>
                      )}
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono-stats">
                        좌투 {batProf.vsLeftEdge >= 0 ? `+${batProf.vsLeftEdge}` : batProf.vsLeftEdge} · 우투{' '}
                        {batProf.vsRightEdge >= 0 ? `+${batProf.vsRightEdge}` : batProf.vsRightEdge} · 득점권{' '}
                        {batProf.rispClutch >= 0 ? `+${batProf.rispClutch}` : batProf.rispClutch} · 변화구 {batProf.vsBreaking}
                      </div>
                    </div>
                  )}
                </>
              )}
              <div className="text-[11px] text-slate-500">
                혹사 관리:{' '}
                <strong
                  className={
                    player.overuse?.riskLevel === '위험'
                      ? 'text-rose-600'
                      : player.overuse?.riskLevel === '주의'
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                  }
                >
                  {player.overuse?.riskLevel ?? '정상'}
                </strong>
                {player.role === '투수'
                  ? ` (${player.overuse?.consecutivePitchDays ?? 0}연투 · 7일 ${player.overuse?.recent7dPitches ?? 0}구)`
                  : ` (연속선발 ${player.overuse?.consecutiveStarts ?? 0}G)`}
                {!scoutView.isFogged && player.potentialTrend && player.potentialTrend !== '안정'
                  ? ` · 잠재력 ${player.potentialTrend}`
                  : ''}
              </div>
            </div>

            {(() => {
              const fran = evaluateFranchiseStar(career, player);
              const detailVal = evaluatePlayerTradeValuationDetailed(career, player);
              return (
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 space-y-1.5">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between gap-2">
                    <span>시장 가치 · 프랜차이즈 · FA</span>
                    <span className="font-mono-stats text-indigo-600 dark:text-indigo-400">
                      {scoutView.isFogged ? '시장지수 미정찰' : `시장지수 ${detailVal.skillMarketIndex} (${tradeVal.tierLabel})`}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-x-2">
                    <span>
                      프랜차이즈 등급:{' '}
                      <strong
                        className={
                          fran.tier === '레전드'
                            ? 'text-amber-600 dark:text-amber-400'
                            : fran.tier === '핵심 프랜차이즈'
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-700 dark:text-slate-200'
                        }
                      >
                        {fran.tier}
                      </strong>{' '}
                      <span className="font-mono-stats text-slate-500">
                        ({fran.score}점 · 소속 {fran.tenureSeasons}시즌
                        {fran.annualMerchBillion > 0 ? ` · 기념상품 연 ${fran.annualMerchBillion}억` : ''})
                      </span>
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    경쟁균형세 예외 선수: {fran.isSalaryCapException ? '지정됨 (50% 제외)' : '미지정'} · 프랜차이즈 등급과 별도 관리
                  </div>
                  {!scoutView.isFogged && detailVal.homeClubSymbolicPremium > 0 && (
                    <div className="text-[11px] font-mono-stats text-amber-700 dark:text-amber-300">
                      원소속 상징성 프리미엄 +{detailVal.homeClubSymbolicPremium}pt
                      {detailVal.tradeRequestRelief > 0
                        ? ` (이적요청 완화 -${detailVal.tradeRequestRelief}pt)`
                        : ''}
                    </div>
                  )}
                  {!scoutView.isFogged && detailVal.lowValueReasons.length > 0 && (
                    <div className="text-[10px] text-rose-600 dark:text-rose-400 space-y-0.5">
                      {detailVal.lowValueReasons.slice(0, 3).map((r, idx) => (
                        <div key={idx}>· {r}</div>
                      ))}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-700 dark:text-slate-300">
                    에이전트: <strong>{agent.name}</strong> ({agent.agency} · {agent.persona})
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    FA 등록일수: <span className="font-mono-stats font-semibold">{faQual.registrationDays}일</span> ({faQual.creditedSeasons}/
                    {faQual.requiredSeasons}시즌)
                    {faQual.grade ? ` · FA ${faQual.grade}등급` : ''}
                    {(player.nationalTeamBonusDays ?? 0) > 0 && (
                      <span className="ml-1.5 font-mono-stats font-bold text-indigo-600 dark:text-indigo-400">
                        (국대 포상 +{player.nationalTeamBonusDays}pt
                        {faQual.shortenedSeasonsByNt > 0 ? ` · FA ${faQual.shortenedSeasonsByNt}시즌 단축!` : ''})
                      </span>
                    )}
                  </div>
                  {(player.nationalTeamBonusDays ?? 0) > 0 && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold shrink-0">
                        국대 포상 포인트
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden max-w-[140px]">
                        <div
                          className="h-full bg-indigo-500 rounded-full"
                          style={{
                            width: `${Math.min(100, Math.round((((player.nationalTeamBonusDays ?? 0) % 145) / 145) * 100) || 100)}%`,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-mono-stats text-slate-500">
                        {player.nationalTeamBonusDays}pt / 145pt(1시즌)
                      </span>
                    </div>
                  )}
                  {player.nationalTeamBonusLog && player.nationalTeamBonusLog.length > 0 && (
                    <div className="text-[10px] font-mono-stats text-indigo-700 dark:text-indigo-300">
                      국대 보상 이력:{' '}
                      {player.nationalTeamBonusLog
                        .slice(0, 3)
                        .map((b) => `${b.tournamentName}(${b.resultTitle}) +${b.daysAwarded}일`)
                        .join(' · ')}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 truncate" title={faQual.compensationRule}>
                    {faQual.compensationRule}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Current Season Stats */}
          <div className="space-y-1.5">
            <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 flex-wrap">
              <Activity className="w-3.5 h-3.5 text-orange-600" />
              <span>{career.season} 시즌 1군 성적</span>
              {player.isTwoWay && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/30">
                  투구 · 타격 동시 집계
                </span>
              )}
            </div>
            {bStats && (
              <div className="space-y-1">
                {player.isTwoWay && (
                  <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    [타격 성적]
                  </div>
                )}
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                  <table className="w-full text-center font-mono-stats text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                      <tr>
                        <th className="py-1.5 px-2">G</th>
                        <th className="py-1.5 px-2">PA</th>
                        <th className="py-1.5 px-2">AB</th>
                        <th className="py-1.5 px-2">H</th>
                        <th className="py-1.5 px-2">HR</th>
                        <th className="py-1.5 px-2">RBI</th>
                        <th className="py-1.5 px-2">R</th>
                        <th className="py-1.5 px-2">BB</th>
                        <th className="py-1.5 px-2">SO</th>
                        <th className="py-1.5 px-2">SB</th>
                        <th className="py-1.5 px-2">AVG</th>
                        <th className="py-1.5 px-2">OBP</th>
                        <th className="py-1.5 px-2">SLG</th>
                        <th className="py-1.5 px-2">OPS</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold text-slate-900 dark:text-white">
                        <td className="py-2 px-2">{bStats.G}</td>
                        <td className="py-2 px-2">{bStats.PA}</td>
                        <td className="py-2 px-2">{bStats.AB}</td>
                        <td className="py-2 px-2">{bStats.H}</td>
                        <td className="py-2 px-2 text-orange-600 dark:text-orange-400">{bStats.HR}</td>
                        <td className="py-2 px-2">{bStats.RBI}</td>
                        <td className="py-2 px-2">{bStats.R}</td>
                        <td className="py-2 px-2">{bStats.BB}</td>
                        <td className="py-2 px-2">{bStats.SO}</td>
                        <td className="py-2 px-2">{bStats.SB}</td>
                        <td className="py-2 px-2">{formatRate3(calcAVG(bStats.H, bStats.AB))}</td>
                        <td className="py-2 px-2">
                          {formatRate3(calcOBP(bStats.H, bStats.BB, bStats.HBP, bStats.AB, bStats.SF))}
                        </td>
                        <td className="py-2 px-2">{formatRate3(calcSLG(bStats.TB, bStats.AB))}</td>
                        <td className="py-2 px-2 text-emerald-700 dark:text-emerald-400">
                          {formatRate3(calcOPS(bStats))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {bSaber && (
                  <SaberStrip
                    items={[
                      { k: 'wRC+', v: fmtSaber(bSaber.wRCPlus, 0), hint: '조정 득점 창출력 (리그 평균 100, 구장 보정 없음)', tone: plusTone(bSaber.wRCPlus) },
                      { k: 'OPS+', v: fmtSaber(bSaber.opsPlus, 0), hint: '리그 평균 대비 OPS (평균 100)', tone: plusTone(bSaber.opsPlus) },
                      { k: 'wOBA', v: fmtRate(bSaber.wOBA), hint: '가중 출루율 (리그 평균 = 리그 출루율)' },
                      { k: 'ISO', v: fmtRate(bSaber.ISO), hint: '순수 장타율 (SLG − AVG)' },
                      { k: 'BABIP', v: fmtRate(bSaber.BABIP), hint: '인플레이 타구 타율' },
                      { k: 'BB%', v: fmtSaber(bSaber.bbPct, 1, '%'), hint: '타석당 볼넷 비율' },
                      { k: 'K%', v: fmtSaber(bSaber.kPct, 1, '%'), hint: '타석당 삼진 비율' },
                    ]}
                  />
                )}
              </div>
            )}
            {pStats && (
              <div className="space-y-1">
                {player.isTwoWay && (
                  <div className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                    [투구 성적]
                  </div>
                )}
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                  <table className="w-full text-center font-mono-stats text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500">
                      <tr>
                        <th className="py-1.5 px-2">G</th>
                        <th className="py-1.5 px-2">GS</th>
                        <th className="py-1.5 px-2">W</th>
                        <th className="py-1.5 px-2">L</th>
                        <th className="py-1.5 px-2">SV</th>
                        <th className="py-1.5 px-2">HLD</th>
                        <th className="py-1.5 px-2">IP</th>
                        <th className="py-1.5 px-2">H</th>
                        <th className="py-1.5 px-2">BB</th>
                        <th className="py-1.5 px-2">SO</th>
                        <th className="py-1.5 px-2">ER</th>
                        <th className="py-1.5 px-2">ERA</th>
                        <th className="py-1.5 px-2">WHIP</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold text-slate-900 dark:text-white">
                        <td className="py-2 px-2">{pStats.G}</td>
                        <td className="py-2 px-2">{pStats.GS ?? 0}</td>
                        <td className="py-2 px-2 text-orange-600 dark:text-orange-400">{pStats.W}</td>
                        <td className="py-2 px-2">{pStats.L}</td>
                        <td className="py-2 px-2">{pStats.SV}</td>
                        <td className="py-2 px-2">{pStats.HLD}</td>
                        <td className="py-2 px-2">{formatIP(pStats.outs)}</td>
                        <td className="py-2 px-2">{pStats.H}</td>
                        <td className="py-2 px-2">{pStats.BB}</td>
                        <td className="py-2 px-2">{pStats.SO}</td>
                        <td className="py-2 px-2">{pStats.ER}</td>
                        <td className="py-2 px-2 text-emerald-700 dark:text-emerald-400">
                          {formatRate2(calcERA(pStats.ER, pStats.outs))}
                        </td>
                        <td className="py-2 px-2">
                          {formatRate2(calcWHIP(pStats.H, pStats.BB, pStats.outs))}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {pSaber && (
                  <SaberStrip
                    items={[
                      {
                        k: 'FIP',
                        v: fmtSaber(pSaber.FIP, 2),
                        hint: '수비 무관 평균자책점 (홈런·볼넷·삼진만으로 계산, 리그 ERA 기준 보정)',
                        tone: pSaber.FIP === null || !saberEnv ? null : pSaber.FIP <= saberEnv.ERA - 0.6 ? 'good' : pSaber.FIP >= saberEnv.ERA + 0.6 ? 'bad' : null,
                      },
                      { k: 'ERA+', v: fmtSaber(pSaber.eraPlus, 0), hint: '리그 평균 대비 평균자책점 (평균 100, 높을수록 좋음)', tone: plusTone(pSaber.eraPlus) },
                      { k: 'K/9', v: fmtSaber(pSaber.k9, 2), hint: '9이닝당 탈삼진' },
                      { k: 'BB/9', v: fmtSaber(pSaber.bb9, 2), hint: '9이닝당 볼넷' },
                      { k: 'HR/9', v: fmtSaber(pSaber.hr9, 2), hint: '9이닝당 피홈런' },
                      { k: 'K/BB', v: fmtSaber(pSaber.kbb, 2), hint: '삼진/볼넷 비율' },
                    ]}
                  />
                )}
              </div>
            )}
          </div>

          {/* Live KBO Career Cumulative Stats */}
          <div className="space-y-1.5">
            <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              <span>KBO 통산 누적 기록 (실시간 합산)</span>
            </div>
            {player.isTwoWay ? (() => {
              const dual = getTwoWayLiveCareerStats(player);
              return (
                <div className="space-y-1.5">
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 font-mono-stats flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-sans text-[10px] font-bold">
                      투구 통산
                    </span>
                    <span>통산 {dual.pitching.G.toLocaleString()}경기</span>
                    <span>
                      <strong className="text-orange-600 dark:text-orange-400">
                        {dual.pitching.W}승 {dual.pitching.L}패
                      </strong>
                    </span>
                    <span>{dual.pitching.SV}세이브</span>
                    <span>{dual.pitching.HLD}홀드</span>
                    <span>{formatIP(dual.pitching.outs)}이닝</span>
                    <span>
                      ERA{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {formatRate2(calcERA(dual.pitching.ER, dual.pitching.outs))}
                      </strong>
                    </span>
                    <span>{dual.pitching.SO.toLocaleString()}탈삼진</span>
                  </div>
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 font-mono-stats flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-sans text-[10px] font-bold">
                      타격 통산
                    </span>
                    <span>통산 {dual.batting.G.toLocaleString()}경기</span>
                    <span>
                      타율{' '}
                      <strong className="text-orange-600 dark:text-orange-400">
                        {formatRate3(dual.batting.AB > 0 ? dual.batting.H / dual.batting.AB : 0)}
                      </strong>
                    </span>
                    <span>{dual.batting.H.toLocaleString()}안타</span>
                    <span>
                      <strong className="text-slate-900 dark:text-white">{dual.batting.HR}홈런</strong>
                    </span>
                    <span>{dual.batting.RBI.toLocaleString()}타점</span>
                    <span>{dual.batting.R.toLocaleString()}득점</span>
                    <span>{dual.batting.SB}도루</span>
                    <span>{dual.batting.BB.toLocaleString()}볼넷</span>
                  </div>
                </div>
              );
            })() : 'AB' in liveCareer ? (
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 font-mono-stats flex flex-wrap gap-x-4 gap-y-1">
                <span>통산 {liveCareer.G.toLocaleString()}경기</span>
                <span>
                  타율{' '}
                  <strong className="text-orange-600 dark:text-orange-400">
                    {formatRate3(liveCareer.AB > 0 ? liveCareer.H / liveCareer.AB : 0)}
                  </strong>
                </span>
                <span>{liveCareer.H.toLocaleString()}안타</span>
                <span>
                  <strong className="text-slate-900 dark:text-white">{liveCareer.HR}홈런</strong>
                </span>
                <span>{liveCareer.RBI.toLocaleString()}타점</span>
                <span>{liveCareer.R.toLocaleString()}득점</span>
                <span>{liveCareer.SB}도루</span>
                <span>{liveCareer.BB.toLocaleString()}볼넷</span>
              </div>
            ) : (
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 font-mono-stats flex flex-wrap gap-x-4 gap-y-1">
                <span>통산 {liveCareer.G.toLocaleString()}경기</span>
                <span>
                  <strong className="text-orange-600 dark:text-orange-400">
                    {liveCareer.W}승 {liveCareer.L}패
                  </strong>
                </span>
                <span>{liveCareer.SV}세이브</span>
                <span>{liveCareer.HLD}홀드</span>
                <span>{formatIP(liveCareer.outs)}이닝</span>
                <span>
                  ERA{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {formatRate2(calcERA(liveCareer.ER, liveCareer.outs))}
                  </strong>
                </span>
                <span>{liveCareer.SO.toLocaleString()}탈삼진</span>
              </div>
            )}
          </div>

          {/* Futures / Sangmu Stats */}
          {fs && fs.G > 0 && (
            <div className="space-y-1.5">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {isServingSangmu
                    ? '상무 피닉스 퓨처스리그 성적'
                    : '2군 퓨처스리그 성적'}
                </span>
              </div>
              <div className="p-3 rounded border border-blue-500/30 bg-blue-500/5 font-mono-stats text-slate-800 dark:text-slate-200">
                {(() => {
                  const sn = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
                  const fg = sn(fs.G);
                  const fab = sn(fs.AB);
                  const fh = sn(fs.H);
                  const fhr = sn(fs.HR);
                  const frbi = sn(fs.RBI);
                  const fw = sn(fs.W);
                  const fl = sn(fs.L);
                  const fouts = sn(fs.outs);
                  const fer = sn(fs.ER);
                  const fso = sn(fs.SO);
                  return player.role === '타자'
                    ? `${fg}경기 · 타율 ${formatRate3(fab > 0 ? fh / fab : 0)} (${fh}안타/${fab}타수) · ${fhr}홈런 · ${frbi}타점`
                    : `${fg}경기 · ${fw}승 ${fl}패 · ${formatIP(fouts)}이닝 · ERA ${formatRate2(
                        calcERA(fer, fouts)
                      )} · ${fso}탈삼진`;
                })()}
              </div>
            </div>
          )}

          {/* Recent Growth Logs */}
          {playerGrowthLogs.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                <span>최근 성장 · 훈련 · 변화 로그</span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded">
                {playerGrowthLogs.map((log) => (
                  <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono-stats text-[10px] text-slate-400 mr-1.5">
                        {log.date}
                      </span>
                      <span className="text-slate-700 dark:text-slate-300">
                        {scoutView.isFogged
                          ? '실전 출전·훈련 추이 기반 기량 변화 (정밀 스카우팅 후 상세 근거 확인)'
                          : log.reason}
                      </span>
                    </div>
                    <span
                      className={`font-mono-stats font-bold shrink-0 ${
                        log.delta >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {scoutView.isFogged
                        ? log.delta >= 0
                          ? '상승 추세'
                          : '하락 추세'
                        : `OVR ${log.delta >= 0 ? `+${log.delta}` : log.delta} (${log.nextAbility})`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
