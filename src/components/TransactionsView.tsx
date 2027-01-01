import { evaluateOverseasRecord } from '../engine/overseasRecord';
import { getMlbPostingCycleSeason } from '../engine/postingRules';
import { isPastForeignExport } from '../utils/foreignExports';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ForeignLastSeasonStats } from './ForeignLastSeasonStats';
import { getForeignLastSeasonYear } from '../engine/foreignLastSeason';
import {
  ArrowLeftRight,
  Clock,
  FileSignature,
  Globe2,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { getTeamForeignQuotaLimits } from '../engine/expansionRules';
import { getNationalityDisplay } from '../data/playerMetadata';
import { NationalityBadge } from './CountryFlag';
import {
  dispatchOverseasScout,
  exercisePlayerOption,
  formatKrwBillionKorean,
  formatKrwContractSummary,
  getActiveKboRuleModifiers,
  releaseDomesticPlayerToWaiver,
  signUnclaimedFreeAgent,
  submitWaiverClaimApplication,
} from '../engine/franchiseSystems';
import {
  diffCalendarDaysIso,
  getReWaiverRestrictionStatus,
  isPostAugustFirstTransfer,
  KBO_WAIVER_FEE_MANWON,
} from '../engine/waiverEngine';
import {
  getRecommendedForeignCandidateId,
  getRecommendedReleaseCandidates,
} from '../engine/recommendations';
import {
  autoSignAiPendingDomesticContracts,
  computeSuggestedTradeCashAdjustment,
  evaluateTradeProposal,
  executeTradeProposal,
  formatDraftPickAssetLabel,
  generateAiDomesticContract,
  getExternalFaMarket,
  getForeignMarketRefreshStatus,
  getForeignScoutMarket,
  getForeignSlotCounts,
  getMyDepartedFaPlayers,
  projectedDraftSlotForTeam,
  quoteForeignPlayerRenewal,
  quoteWinterDomesticSalaryRenewal,
  refreshVirtualForeignMarket,
  releaseDevelopmentalPlayer,
  releaseForeignPlayer,
  renewForeignPlayerContract,
  renewWinterDomesticSingleYearSalary,
  resolveTempInjuryForeign,
  signDomesticContractOneClick,
  signExternalFaPlayer,
  signForeignCandidate,
  signTempInjuryForeignCandidate,
  TradeEvaluationResult,
  usdToKrwBillion,
} from '../engine/transactions';
import {
  advanceFaCompetitionRound,
  calculateExactFaContractBreakdown,
  computeClubMinFaAavBillion,
  declinePendingUserFaApproval,
  getClubFaBidSummary,
  getFaMarketCycleSeason,
  getTeamExternalFaSigningCount,
  isOverseasFaEligible,
  MAX_EXTERNAL_FA_PER_CLUB,
  setUserClubAutoFaBidEnabled,
  submitUserClubFaBid,
  syncAllClubsAutoFaBids,
} from '../engine/faCompetitionEngine';
import {
  buildTeamFaProtectionPool,
  evaluateAiCompensationDecision,
  formatFaPlayerSeasonStatsBrief,
  scoreCompensationCandidateForTeam,
} from '../engine/faCompensationEngine';
import { formatCompactPlayerPosition } from '../engine/positionEngine';
import { isLifetimeOneClubFaRetentionPlayer } from '../engine/franchiseStarEngine';
import { isVirtualForeignPortraitUrl, renderPlayerSilhouetteDataUrl } from '../engine/playerPortraitEngine';
import { resolveLicensedPortraitByPermanentId } from '../data/playerPortraitRegistry';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { getMlbClubMeta, MlbTeamLogo } from './MlbTeamLogo';
import { formatOverseasClubName, sanitizeOverseasDisplayText } from '../data/overseasLeagueBranding';
import { PlayerPortrait } from './PlayerPortrait';
import {
  advanceOverseasReturneeMarketRound,
  computePlayerTradeValue,
  computeSalaryCapSummary,
  confirmFaProtectionList,
  getOverseasReturneeContractTerms,
  getTradeWindowStatus,
  resolveUserFaCompensationPick,
  signOverseasReturnee,
} from '../engine/deepFranchise';
import {
  acceptIncomingTradeOffer,
  getPendingIncomingTradeOffers,
  getTradeBlockIneligibilityReason,
  MAX_TRADE_BLOCK_PACKAGE_PLAYERS,
  MAX_TRADE_BLOCK_PLAYERS,
  rejectIncomingTradeOffer,
  setTradeBlockMode,
  setTradeBlockPreference,
  solicitIncomingTradeOffers,
  WANTED_TRADE_POSITION_LABEL,
  type WantedTradePosition,
  solicitTradeBlockCompetingOffers,
  togglePlayerOnTradeBlock,
  togglePlayerTradeBlocked,
  TRADE_BLOCK_MODES,
  TRADE_BLOCK_PREFERENCES,
} from '../engine/incomingTradeEngine';
import {
  ContractCapPreviewResult,
  formatBillionExactKorean,
  formatManwonKorean,
  getCurrentCareerDate,
  previewContractSalaryCapImpact,
} from '../engine/salaryCapEngine';
import {
  evaluateFranchiseStar,
  evaluateLegendTradeAvailability,
  getTeamFranchiseStars,
  isEligibleForNonFaMultiYearContract,
  proposeNonFaMultiYearContract,
  quoteNonFaMultiYearContract,
} from '../engine/franchiseStarEngine';
import { findRivalryBetween } from '../engine/rivalryEngine';
import { getTeamOwnedUpcomingDraftPicks, TRADEABLE_DRAFT_PICK_MAX_ROUND } from '../engine/leagueLifeEngine';
import { isMilitaryServing } from '../engine/militaryEngine';
import {
  formatFoggedRatingRange,
  getScoutedRatingDisplay,
  getScoutedSortValues,
} from '../engine/scoutingFogEngine';
import {
  CareerSave,
  Player,
  ScoutDispatchMission,
  TeamId,
  TradeDraftPickAsset,
  VirtualForeignPoolItem,
} from '../types/kbo';
import {
  getHandednessBadgeClass,
  resolveCandidateHandedness,
  resolveForeignCandidateHandedness,
} from '../utils/handedness';
import { CoachesManagementPanel } from './CoachesManagementPanel';
import { ContractApprovalModal } from './ContractApprovalModal';
import { LongTermContractModal } from './LongTermContractModal';
import { PlayerCategoryTag } from './PlayerCategoryTag';
import {
  FranchiseStarIcon,
  isFranchiseStarPlayer,
  PlayerCompactTag,
  PlayerFaCountdownBadge,
  PlayerForeignFlag,
} from './PlayerStatusCompact';
import { TeamLogo } from './TeamLogo';
import { DraftPickHoldingsBoard } from './DraftPickHoldingsBoard';

export type TransactionsSubTab = 'contracts' | 'fa' | 'free' | 'foreign' | 'coaches' | 'trade' | 'waiver';

interface TransactionsViewProps {
  career: CareerSave;
  initialSubTab?: TransactionsSubTab;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onSelectPlayer?: (playerId: string) => void;
  onOpenLeagueAcquisitions?: () => void;
  onOpenPosting?: () => void;
}

interface FaMarketOfferRowProps {
  mode: 'own' | 'external';
  career: CareerSave;
  fogOfWarScouting?: boolean;
  salaryCap: ReturnType<typeof computeSalaryCapSummary>;
  item: ReturnType<typeof getExternalFaMarket>[number];
  neg: NonNullable<CareerSave['faCompetition']>['negotiations'][string] | undefined;
  isFranchiseStar: boolean;
  onSelectPlayer?: (playerId: string) => void;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNotice: (notice: { type: 'ok' | 'err'; text: string } | null) => void;
  onOpenPendingContract: (pending: {
    preview: ContractCapPreviewResult;
    confirmLabel?: string;
    execute: () => void;
  }) => void;
  onOpenLongTermNegotiation?: (playerId: string) => void;
}

const FaMarketOfferRow: React.FC<FaMarketOfferRowProps> = React.memo(
  ({
    mode,
    career,
    fogOfWarScouting = false,
    salaryCap,
    item,
    neg,
    isFranchiseStar,
    onSelectPlayer,
    onUpdateCareer,
    onNotice,
    onOpenPendingContract,
    onOpenLongTermNegotiation,
  }) => {
    const p = item.player;
    const [years, setYears] = useState<number>(() =>
      Math.min(item.maxRealisticYears, item.fairYears)
    );
    const [totalStr, setTotalStr] = useState<string>(() => item.fairTotalBillion.toFixed(1));

    const effectiveYears = Math.min(item.maxRealisticYears, Math.max(1, years));
    const amtNum = Number(totalStr);
    const validAmt = Number.isFinite(amtNum) && amtNum > 0 ? amtNum : item.fairTotalBillion;

    const exactOffer = useMemo(
      () =>
        calculateExactFaContractBreakdown(validAmt, effectiveYears, {
          age: p.age,
          injuryHistoryCount: p.injuryHistoryCount,
          season: career.season,
        }),
      [validAmt, effectiveYears, p.age, p.injuryHistoryCount, career.season]
    );

    const livePreview = useMemo(() => {
      const estSigningBonus = exactOffer.signingBonusBillion;
      const estAnnual = exactOffer.annualSalaryBillion;
      const estOptionTotal = exactOffer.optionTotalBillion;
      const estOptionAnnual = Number((estOptionTotal / Math.max(1, effectiveYears)).toFixed(2));
      if (mode === 'own') {
        return previewContractSalaryCapImpact(career, {
          title: `${p.name} 원소속 FA 재계약 승인 (${effectiveYears}년 총액 ${exactOffer.totalBillion.toFixed(1)}억 원)`,
          beforeOverride: salaryCap,
          items: [
            {
              existingPlayerId: p.id,
              playerName: p.name,
              category: '국내',
              years: effectiveYears,
              annualSalaryBillion: estAnnual,
              signingBonusBillion: estSigningBonus,
              incentiveTotalBillion: estOptionTotal,
              optionBonusExpectedBillion: estOptionAnnual,
              cashRequiredNowBillion: estSigningBonus,
            },
          ],
        });
      }
      // 연봉은 시즌 월별 분할 지급, A/B등급 보상금은 보호명단 확정 이후 정산, 방출 자유계약 선수는 보상금 0원
      const upfrontComp =
        !p.releasedAfter2026 && item.grade === 'C' ? item.cashCompBillion : 0;
      return previewContractSalaryCapImpact(career, {
        title: `${p.name} ${p.releasedAfter2026 ? '무소속 자유계약' : `외부 FA ${item.grade}등급`} 공식 제안 (${effectiveYears}년 총액 ${exactOffer.totalBillion.toFixed(1)}억 원)`,
        beforeOverride: salaryCap,
        items: [
          {
            existingPlayerId: p.id,
            playerName: p.name,
            category: '국내',
            years: effectiveYears,
            annualSalaryBillion: estAnnual,
            signingBonusBillion: estSigningBonus,
            incentiveTotalBillion: estOptionTotal,
            optionBonusExpectedBillion: estOptionAnnual,
            cashRequiredNowBillion: estSigningBonus,
            extraCompensationBillion: upfrontComp,
            isNewIncomingPlayer: true,
          },
        ],
        extraBlockingChecks: career.pendingFaProtection
          ? ['미제출 FA 보상선수 보호명단을 먼저 제출해야 추가 외부 FA 계약이 가능합니다.']
          : [],
      });
    }, [
      mode,
      career,
      salaryCap,
      p.id,
      p.name,
      p.releasedAfter2026,
      effectiveYears,
      exactOffer,
      item.grade,
      item.cashCompBillion,
    ]);

    const logoTeamId = mode === 'own' ? career.playerTeamId : p.teamId;

    return (
      <div
        className={`${
          mode === 'own' ? 'py-2.5' : 'py-3'
        } flex flex-col lg:flex-row lg:items-center justify-between gap-3`}
      >
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
            <PlayerPortrait
              player={p}
              season={career.season}
              size="xs"
              showTeamBadge={false}
              showSourceTag={false}
            />
            {!p.releasedAfter2026 && <TeamLogo teamId={logoTeamId} size="xs" />}
            <button
              type="button"
              onClick={() => onSelectPlayer?.(p.id)}
              className="font-extrabold text-[13px] sm:text-xs text-slate-900 dark:text-white hover:underline shrink-0 whitespace-nowrap"
            >
              {p.name}
            </button>
            <FranchiseStarIcon active={isFranchiseStar} />
            {(() => {
              const lr = isLifetimeOneClubFaRetentionPlayer(career, p, p.formerTeamId ?? p.teamId);
              if (!lr.isLifetimeAnchor) return null;
              return (
                <span
                  title={
                    mode === 'own'
                      ? lr.reason
                      : `${lr.reason} (제안 가능 · 타 구단 영입 시 시장 기준을 크게 상회하는 파격 조건 필요)`
                  }
                  className="px-1.5 py-0.5 rounded bg-indigo-600/15 border border-indigo-500/50 text-[10px] font-extrabold text-indigo-700 dark:text-indigo-300 shrink-0"
                >
                  {mode === 'own' ? '원클럽맨 잔류 희망' : '원소속 잔류 의사 높음'}
                </span>
              );
            })()}
            {p.releasedAfter2026 ? (
              <span className="px-1.5 py-0.5 rounded bg-slate-500/15 border border-slate-500/40 text-[10px] font-extrabold text-slate-700 dark:text-slate-200 shrink-0">
                무소속 · 전 {KBO_TEAMS[p.formerTeamId ?? p.teamId]?.shortName ?? p.teamId}
              </span>
            ) : item.isMegaFranchise ? (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-[10px] font-extrabold text-amber-800 dark:text-amber-300 shrink-0">
                {mode === 'own' ? `FA · ${item.tierLabel}` : `FA ${item.grade}등급 · ${item.tierLabel}`}
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                {mode === 'own'
                  ? `· FA (${item.tierLabel})`
                  : `· FA ${item.grade}등급 (${item.tierLabel})`}
              </span>
            )}
            {isOverseasFaEligible(p) && p.age < 33 && evaluateOverseasRecord(p, getMlbPostingCycleSeason(career)).isGood && !neg?.mlbOffer && neg?.mlbStatus !== 'MLB협상결렬' && (
              <span
                title="해외 FA 자격 보유 — 구단 승인 없이 FA 시장에서 APB 구단 제안을 받아 직접 진출 가능"
                className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/45 text-[10px] font-bold text-sky-700 dark:text-sky-300 shrink-0"
              >
                해외 FA · APB 가능
              </span>
            )}
            <span className="font-mono-stats text-slate-500 dark:text-slate-400 shrink-0">
              {p.position} · 만 {p.age}세 · OVR{' '}
              {mode === 'external'
                ? getScoutedRatingDisplay(career, p, fogOfWarScouting).ovrText
                : p.ability}
            </span>
            {mode === 'external' && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                · 에이전트 {p.agent?.persona ?? '표준'}
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            {(() => {
              const { minRequiredAavBillion } = computeClubMinFaAavBillion(
                career,
                p,
                {
                  fairTotalBillion: item.fairTotalBillion,
                  fairYears: item.fairYears,
                  fairAavBillion: item.fairAavBillion,
                  isMegaFranchise: item.isMegaFranchise,
                  tierLabel: item.tierLabel,
                },
                mode === 'own'
              );
              return mode === 'own'
                ? `원소속팀 재계약 보상 없음 · 적정 기준 ${item.fairYears}년 ${item.fairTotalBillion.toFixed(1)}억 (연평균 AAV ${item.fairAavBillion.toFixed(1)}억 · 최소 요구 AAV ${minRequiredAavBillion.toFixed(1)}억 · 최대 ${item.maxRealisticYears}년) · ${item.valuationSummary}`
                : `${item.compensationRule} · 기준 ${item.fairYears}년 ${item.fairTotalBillion.toFixed(1)}억 (연평균 AAV ${item.fairAavBillion.toFixed(1)}억 · 최소 요구 AAV ${minRequiredAavBillion.toFixed(1)}억 · 최대 ${item.maxRealisticYears}년) · ${item.valuationSummary}`;
            })()}
          </div>
          <div className="text-[10px] font-mono-stats text-slate-500 dark:text-slate-400">
            제안 구성: 연평균(AAV) {(validAmt / Math.max(1, effectiveYears)).toFixed(2)}억 · 계약금 {exactOffer.signingBonusBillion.toFixed(2)}억 + 연봉{' '}
            {exactOffer.annualSalaryBillion.toFixed(2)}억×{effectiveYears}년 + 옵션{' '}
            {exactOffer.optionTotalBillion.toFixed(2)}억 = 총{' '}
            {formatBillionExactKorean(exactOffer.totalBillion)}
          </div>
          {neg &&
            (neg.bids.length > 0 ||
              Boolean(neg.mlbOffer) ||
              neg.mlbStatus === 'MLB협상결렬') && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                {neg.bids.length > 0 && (
                  <>
                    <span className="font-bold text-orange-600 dark:text-amber-400">
                      경쟁 입찰 ({neg.bids.length}개 구단):
                    </span>
                    {neg.bids.map((b) => (
                      <span
                        key={b.teamId}
                        className={`px-1.5 py-0.5 rounded border font-mono-stats ${
                          b.teamId === career.playerTeamId
                            ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold'
                            : mode === 'own'
                            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {KBO_TEAMS[b.teamId].shortName} {b.years}년 {b.totalBillion.toFixed(1)}억
                        {b.isOriginalClub ? ' (원소속)' : ''}
                        {b.teamId === career.playerTeamId && b.isAutoBid ? ' · 자동' : ''}
                      </span>
                    ))}
                  </>
                )}
                {neg.mlbOffer && neg.mlbStatus === 'MLB제안접수' && (
                  <span
                    title={neg.mlbOffer.evaluationNote}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-sky-500/60 bg-sky-500/15 text-sky-800 dark:text-sky-200 font-mono-stats font-bold"
                  >
                    <MlbTeamLogo teamName={neg.mlbOffer.mlbTeam} size="xs" />
                    <span>
                      APB {getMlbClubMeta(neg.mlbOffer.mlbTeam).koreanName} {neg.mlbOffer.years}년 $
                      {neg.mlbOffer.guaranteedUsdMillions}M
                    </span>
                  </span>
                )}
                {neg.mlbStatus === 'MLB협상결렬' && (
                  <span className="px-1.5 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold">
                    APB 협상 결렬 · KPB FA 잔류 협상 중
                  </span>
                )}
              </div>
            )}
          <div className="text-[11px] font-mono-stats text-slate-600 dark:text-slate-300">
            {mode === 'own' || p.releasedAfter2026 ? '사전 샐러리캡 검사:' : 'FA 사전 샐러리캡 검사:'}{' '}
            {livePreview.after.overCapBillion > 0 ? (
              <span className="text-rose-600 dark:text-rose-400 font-bold">
                초과 예상 +{formatBillionExactKorean(livePreview.after.overCapBillion)} · 제재금{' '}
                {formatBillionExactKorean(livePreview.after.luxuryTaxBillion)} (
                {livePreview.after.luxuryTaxRatePct}%)
                {livePreview.willTriggerDraftPenalty ? ' · 1R -9단계 경고' : ''}
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                상한 이내 (반영 후 {livePreview.after.teamTop40PayrollBillion.toFixed(2)}억 /{' '}
                {livePreview.after.capBillion.toFixed(2)}억)
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={effectiveYears}
            onChange={(e) => setYears(Number(e.target.value))}
            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
          >
            {Array.from({ length: item.maxRealisticYears }, (_, idx) => idx + 1).map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.5"
            min="0.5"
            value={totalStr}
            onChange={(e) => setTotalStr(e.target.value)}
            className="w-24 px-2 py-1 text-right font-mono-stats rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <span className="text-slate-500">억</span>

          {mode === 'own' ? (
            <>
            <button
              type="button"
              data-testid="own-fa-bid"
              title="FA 경쟁 입찰에 참여합니다. 타 구단과 같은 방식으로 라운드가 지날수록 선수 요구 기준이 내려가며, 우리 구단이 최고 조건이면 단장 승인 대기로 전환됩니다."
              onClick={() => {
                const amt = Number(totalStr);
                if (!Number.isFinite(amt) || amt <= 0) {
                  onNotice({ type: 'err', text: '올바른 FA 입찰 총액을 입력해 주세요.' });
                  return;
                }
                try {
                  onNotice(null);
                  const res = submitUserClubFaBid(career, p.id, effectiveYears, amt);
                  onUpdateCareer(res.nextCareer, res.backupSnapshot);
                  onNotice({ type: 'ok', text: res.message });
                } catch (err) {
                  onNotice({
                    type: 'err',
                    text: err instanceof Error ? err.message : 'FA 입찰 오류',
                  });
                }
              }}
              className="px-2.5 py-1.5 rounded border border-indigo-500/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 font-bold"
            >
              재계약 입찰 참여
            </button>
            <button
              type="button"
              onClick={() => {
                const amt = Number(totalStr);
                if (!Number.isFinite(amt) || amt <= 0) {
                  onNotice({ type: 'err', text: '올바른 계약 총액을 입력해 주세요.' });
                  return;
                }
                onOpenPendingContract({
                  preview: livePreview,
                  confirmLabel: '단장 승인 · 원소속 FA 재계약 제안',
                  execute: () => {
                    try {
                      onNotice(null);
                      const res = signExternalFaPlayer(career, p.id, effectiveYears, amt);
                      onUpdateCareer(res.nextCareer, res.backupSnapshot);
                      onNotice({ type: res.accepted ? 'ok' : 'err', text: res.message });
                    } catch (err) {
                      onNotice({
                        type: 'err',
                        text: err instanceof Error ? err.message : 'FA 재계약 오류',
                      });
                    }
                  },
                });
              }}
              className="px-3 py-1.5 rounded bg-orange-600 hover:bg-orange-700 text-white font-bold"
            >
              원소속 재계약 제안
            </button>
            {onOpenLongTermNegotiation && (
              <button
                type="button"
                onClick={() => onOpenLongTermNegotiation(p.id)}
                className="px-2.5 py-1.5 rounded border border-amber-500/60 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 font-bold"
                title="연도별 연봉 구조 · 구단/선수/상호옵션 · 바이아웃 · 인센티브 조건 상세 협상"
              >
                상세 장기계약
              </button>
            )}
            </>
          ) : (() => {
            const extLifetime = isLifetimeOneClubFaRetentionPlayer(
              career,
              p,
              p.formerTeamId ?? p.teamId
            );
            const lifetimeTooltip = extLifetime.isLifetimeAnchor
              ? `${extLifetime.reason} — 제안은 가능하지만 원소속 잔류 의사가 매우 높아 파격 조건이 필요합니다.`
              : undefined;
            return (
              <>
                <button
                  type="button"
                  disabled={Boolean(career.pendingFaProtection)}
                  title={lifetimeTooltip}
                  onClick={() => {
                    const amt = Number(totalStr);
                    if (!Number.isFinite(amt) || amt <= 0) {
                      onNotice({ type: 'err', text: '올바른 FA 입찰 총액을 입력해 주세요.' });
                      return;
                    }
                    try {
                      onNotice(null);
                      const res = submitUserClubFaBid(career, p.id, effectiveYears, amt);
                      onUpdateCareer(res.nextCareer, res.backupSnapshot);
                      onNotice({ type: 'ok', text: res.message });
                    } catch (err) {
                      onNotice({
                        type: 'err',
                        text: err instanceof Error ? err.message : 'FA 입찰 오류',
                      });
                    }
                  }}
                  className="px-2.5 py-1.5 rounded border border-indigo-500/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 disabled:opacity-40 font-bold"
                >
                  입찰 참여
                </button>
                <button
                  type="button"
                  disabled={Boolean(career.pendingFaProtection)}
                  title={lifetimeTooltip}
                  onClick={() => {
                    const amt = Number(totalStr);
                    if (!Number.isFinite(amt) || amt <= 0) {
                      onNotice({ type: 'err', text: '올바른 FA 제안 총액을 입력해 주세요.' });
                      return;
                    }
                    onOpenPendingContract({
                      preview: livePreview,
                      confirmLabel: extLifetime.isLifetimeAnchor
                        ? '단장 승인 · 외부 FA 공식 제안 (잔류 의사 높음)'
                        : '단장 승인 · 외부 FA 공식 제안',
                      execute: () => {
                        try {
                          onNotice(null);
                          const res = signExternalFaPlayer(career, p.id, effectiveYears, amt);
                          onUpdateCareer(res.nextCareer, res.backupSnapshot);
                          onNotice({ type: res.accepted ? 'ok' : 'err', text: res.message });
                        } catch (err) {
                          onNotice({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'FA 제안 오류',
                          });
                        }
                      },
                    });
                  }}
                  className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold"
                >
                  공식 제안
                </button>
                {onOpenLongTermNegotiation && (
                  <button
                    type="button"
                    disabled={Boolean(career.pendingFaProtection)}
                    onClick={() => onOpenLongTermNegotiation(p.id)}
                    className="px-2.5 py-1.5 rounded border border-amber-500/60 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 disabled:opacity-40 font-bold"
                    title="연도별 연봉 구조 · 구단/선수/상호옵션 · 바이아웃 · 인센티브 조건 상세 협상"
                  >
                    상세 장기계약
                  </button>
                )}
              </>
            );
          })()}
        </div>
      </div>
    );
  }
);

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  career,
  initialSubTab = 'contracts',
  fogOfWarScouting = false,
  onUpdateCareer,
  onSelectPlayer,
  onOpenLeagueAcquisitions,
  onOpenPosting,
}) => {
  const fmtScoutOvrPot = (pl: Player) => {
    const sv = getScoutedRatingDisplay(career, pl, fogOfWarScouting);
    return `${sv.ovrText}/${sv.potText}`;
  };
  const [subTab, setSubTab] = useState<TransactionsSubTab>(initialSubTab);
  const [franYearsMap, setFranYearsMap] = useState<Record<string, number>>({});
  const [franAnnualMap, setFranAnnualMap] = useState<Record<string, string>>({});
  const [franBonusMap, setFranBonusMap] = useState<Record<string, string>>({});

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setFranYearsMap({});
    setFranAnnualMap({});
    setFranBonusMap({});
  }, [career.season, career.playerTeamId]);

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  // 트레이드 제안 받기: 받고 싶은 포지션 ('' = 상관없음)
  const [wantedTradePos, setWantedTradePos] = useState<WantedTradePosition | ''>('');
  const [domesticFilter, setDomesticFilter] = useState<'pending' | 'all'>('pending');
  const [nonFaScope, setNonFaScope] = useState<'all' | 'franchise' | 'regular'>('all');
  const [franchiseSearch, setFranchiseSearch] = useState<string>('');
  const [domesticSearch, setDomesticSearch] = useState<string>('');
  const [faSearch, setFaSearch] = useState<string>('');
  const [freeAgentSearch, setFreeAgentSearch] = useState<string>('');
  const [protectionSearch, setProtectionSearch] = useState<string>('');
  const [foreignSearch, setForeignSearch] = useState<string>('');
  const [tradeGiveSearch, setTradeGiveSearch] = useState<string>('');
  const [tradeReceiveSearch, setTradeReceiveSearch] = useState<string>('');
  const [waiverReleaseSearch, setWaiverReleaseSearch] = useState<string>('');
  const [foreignMarketFilter, setForeignMarketFilter] = useState<'전체' | '외국인' | '아시아쿼터'>('전체');
  const [foreignHandFilter, setForeignHandFilter] = useState<'전체' | '우투' | '좌투' | '우타' | '좌타' | '양타'>('전체');
  const [replaceId, setReplaceId] = useState<string>('');
  const [tempInjuryReplaceId, setTempInjuryReplaceId] = useState<string>('');

  // 3-step trade state
  const myForeignLimits = useMemo(
    () => getTeamForeignQuotaLimits(career, career.playerTeamId),
    [career]
  );
  const otherTeams = getActiveTeamIds(career).filter((t) => t !== career.playerTeamId);
  const [targetTeam, setTargetTeam] = useState<TeamId>(otherTeams[0]);
  const [giveIds, setGiveIds] = useState<string[]>([]);
  const [receiveIds, setReceiveIds] = useState<string[]>([]);
  const [cashInclude, setCashInclude] = useState<number>(0);
  const [receiveCashInclude, setReceiveCashInclude] = useState<number>(0);
  const [giveDraftPicks, setGiveDraftPicks] = useState<TradeDraftPickAsset[]>([]);
  const [receiveDraftPicks, setReceiveDraftPicks] = useState<TradeDraftPickAsset[]>([]);
  const [tradeEval, setTradeEval] = useState<TradeEvaluationResult | null>(null);

  const myOwnedDraftPicks = useMemo(
    () => getTeamOwnedUpcomingDraftPicks(career, career.playerTeamId, TRADEABLE_DRAFT_PICK_MAX_ROUND),
    [career]
  );
  const targetOwnedDraftPicks = useMemo(
    () => getTeamOwnedUpcomingDraftPicks(career, targetTeam, TRADEABLE_DRAFT_PICK_MAX_ROUND),
    [career, targetTeam]
  );

  const toggleDraftPickAsset = (
    list: TradeDraftPickAsset[],
    pick: TradeDraftPickAsset
  ): TradeDraftPickAsset[] => {
    const exists = list.some((p) => p.round === pick.round && p.originalTeamId === pick.originalTeamId);
    if (exists) {
      return list.filter((p) => !(p.round === pick.round && p.originalTeamId === pick.originalTeamId));
    }
    return [...list, pick].sort(
      (a, b) => a.round - b.round || a.originalTeamId.localeCompare(b.originalTeamId)
    );
  };

  const resolveOwnedPickForRound = (
    owned: TradeDraftPickAsset[],
    ownerTeamId: TeamId,
    round: number
  ): TradeDraftPickAsset | null => {
    const matches = owned.filter((p) => p.round === round);
    return matches.find((p) => p.originalTeamId === ownerTeamId) ?? matches[0] ?? null;
  };
  const [protectedSelection, setProtectedSelection] = useState<string[]>([]);
  const [pendingContract, setPendingContract] = useState<{
    preview: ContractCapPreviewResult;
    confirmLabel?: string;
    execute: () => void;
  } | null>(null);
  const [longTermTargetId, setLongTermTargetId] = useState<string | null>(null);
  const handleOpenLongTermNegotiation = useCallback((playerId: string) => {
    setLongTermTargetId(playerId);
  }, []);

  const handleSetNotice = useCallback(
    (nextNotice: { type: 'ok' | 'err'; text: string } | null) => setNotice(nextNotice),
    []
  );
  const handleOpenPendingContract = useCallback(
    (pending: {
      preview: ContractCapPreviewResult;
      confirmLabel?: string;
      execute: () => void;
    }) => setPendingContract(pending),
    []
  );

  const cashBalance = career.finances.cashBalanceBillion;
  const salaryCap = useMemo(
    () => computeSalaryCapSummary(career, career.playerTeamId),
    [career]
  );
  const myDepartedFa = useMemo(() => getMyDepartedFaPlayers(career), [career]);
  const externalFaMarket = useMemo(
    () => getExternalFaMarket(career, { fogOfWarScouting }),
    [career, fogOfWarScouting]
  );
  // KBO 공식 FA(보상 규정 대상)와 구단에서 방출된 무소속 선수(보상 없음)는 별도 시장으로 구분
  const officialExternalFa = useMemo(
    () => externalFaMarket.filter((item) => !item.player.releasedAfter2026),
    [externalFaMarket]
  );
  const releasedFreeAgents = useMemo(
    () => externalFaMarket.filter((item) => item.player.releasedAfter2026),
    [externalFaMarket]
  );
  const faFranchiseStarIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of myDepartedFa) {
      if (isFranchiseStarPlayer(career, item.player)) ids.add(item.player.id);
    }
    for (const item of externalFaMarket) {
      if (isFranchiseStarPlayer(career, item.player)) ids.add(item.player.id);
    }
    return ids;
  }, [career, myDepartedFa, externalFaMarket]);
  const clubBidSummaries = useMemo(() => getClubFaBidSummary(career), [career]);
  const myExternalFaCount = useMemo(
    () => getTeamExternalFaSigningCount(career, career.playerTeamId),
    [career]
  );
  const autoFaSyncKeyRef = useRef<string>('');

  // FA 탭 진입 시 미초기화·미동기화 FA가 있으면 전 구단 자동 입찰을 즉시 실행 (기존 세이브 호환)
  useEffect(() => {
    if (subTab !== 'fa' && subTab !== 'free') return;
    const allOpenFa = [...myDepartedFa, ...externalFaMarket];
    if (allOpenFa.length === 0) return;
    const faCycleSeason = getFaMarketCycleSeason(career);
    const faComp = career.faCompetition?.season === faCycleSeason ? career.faCompetition : undefined;
    const hasMissingNeg =
      !faComp ||
      allOpenFa.some((item) => {
        const neg = faComp.negotiations[item.player.id];
        return !neg || (neg.status === '입찰중' && neg.bids.length === 0);
      });
    if (!hasMissingNeg) return;
    const syncKey = `${career.careerId}-${faCycleSeason}-${allOpenFa.length}-${faComp?.round ?? 0}-${faComp?.autoBidForUserClub ?? 'u'}`;
    if (autoFaSyncKeyRef.current === syncKey) return;
    autoFaSyncKeyRef.current = syncKey;
    const res = syncAllClubsAutoFaBids(career);
    onUpdateCareer(res.nextCareer);
  }, [subTab, career, myDepartedFa, externalFaMarket, onUpdateCareer]);
  const overseasReturnees = useMemo(
    () => (career.overseasReturnPool ?? []).filter((r) => !r.signed),
    [career.overseasReturnPool]
  );
  const signedOverseasReturnees = useMemo(
    () => (career.overseasReturnPool ?? []).filter((r) => Boolean(r.signed)),
    [career.overseasReturnPool]
  );
  const pendingIncomingTrades = useMemo(() => getPendingIncomingTradeOffers(career), [career]);
  const tradeWindow = useMemo(() => getTradeWindowStatus(career), [career]);
  const isTradeClosed = !tradeWindow.isOpen;
  const releaseRecommendations = useMemo(
    () => getRecommendedReleaseCandidates(career, 5),
    [career]
  );
  const domesticReleasable = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.teamId === career.playerTeamId &&
            p.category === '국내' &&
            (p.rosterTier === '2군' || p.rosterTier === '1군') &&
            !isMilitaryServing(p.militaryStatus)
        )
        .sort((a, b) => a.ability - b.ability),
    [career.players, career.playerTeamId]
  );

  const matchesQuery = (query: string, ...fields: (string | number | undefined | null)[]) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return fields.some((f) => f !== undefined && f !== null && String(f).toLowerCase().includes(q));
  };

  const myPlayers = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.teamId === career.playerTeamId &&
            p.rosterTier !== 'FA' &&
            p.rosterTier !== '은퇴' &&
            p.rosterTier !== '해외이적' &&
            p.rosterTier !== '제외후보'
        )
        .sort((a, b) => b.ability - a.ability),
    [career.players, career.playerTeamId]
  );

  const isWinterOffseason = career.phase === 'OFFSEASON';
  const targetSeasonForDomestic =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season
      ? career.season
      : career.phase === 'OFFSEASON' || career.phase === 'POSTSEASON'
      ? career.season + 1
      : career.season;
  const getEffEndSeason = (p: Player) => {
    const yrs = Math.max(1, p.contract.years ?? 1);
    return Math.max(
      p.contract.endSeason ?? 0,
      p.contract.pendingExtension?.endSeason ?? 0,
      typeof p.contract.startSeason === 'number' && p.contract.startSeason > 0
        ? p.contract.startSeason + yrs - 1
        : 0,
      typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason > 0
        ? p.signedAsFaSeason + yrs - 1
        : 0
    );
  };

  const myDomestic = useMemo(() => myPlayers.filter((p) => p.category === '국내'), [myPlayers]);
  const pendingDomestic = useMemo(
    () =>
      myDomestic.filter((p) => {
        const effEnd = getEffEndSeason(p);
        const hasCoveringPendingExt = Boolean(
          p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= targetSeasonForDomestic
        );
        if (hasCoveringPendingExt) return false;
        if (isWinterOffseason) {
          return !(p.contract.status === '확정' && effEnd >= targetSeasonForDomestic);
        }
        return p.contract.status === '미확인' || p.contract.status === '만료';
      }),
    [myDomestic, isWinterOffseason, targetSeasonForDomestic]
  );
  const visibleDomestic = domesticFilter === 'pending' ? pendingDomestic : myDomestic;

  const targetDomestic = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.teamId === targetTeam &&
            p.category === '국내' &&
            p.rosterTier !== 'FA' &&
            p.rosterTier !== '은퇴' &&
            p.rosterTier !== '해외이적' &&
            p.rosterTier !== '제외후보'
        )
        .sort((a, b) => {
          if (!fogOfWarScouting) return b.ability - a.ability;
          const sa = getScoutedSortValues(career, a, true);
          const sb = getScoutedSortValues(career, b, true);
          return sb.ovr - sa.ovr || sb.pot - sa.pot || a.name.localeCompare(b.name, 'ko');
        }),
    [career, targetTeam, fogOfWarScouting]
  );

  // 트레이드 협상 테이블 정리: 선택해 둔 뒤 소속이 바뀐 선수(다른 제안 수락·방출·웨이버·이적 등)는
  //  목록에 보이지 않은 채 선택에 남아 "소속이 아닌 선수" 차단을 일으키므로 자동으로 빼고 알림
  const isTradeSelectable = (p: Player | undefined, teamId: TeamId): p is Player =>
    Boolean(
      p &&
        p.teamId === teamId &&
        p.category === '국내' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보'
    );
  useEffect(() => {
    const dropped: string[] = [];
    const keepGive = giveIds.filter((id) => {
      const ok = isTradeSelectable(career.players[id], career.playerTeamId);
      if (!ok) dropped.push(career.players[id]?.name ?? id);
      return ok;
    });
    const keepReceive = receiveIds.filter((id) => {
      const ok = isTradeSelectable(career.players[id], targetTeam);
      if (!ok) dropped.push(career.players[id]?.name ?? id);
      return ok;
    });
    if (!dropped.length) return;
    if (keepGive.length !== giveIds.length) setGiveIds(keepGive);
    if (keepReceive.length !== receiveIds.length) setReceiveIds(keepReceive);
    setTradeEval(null);
    setNotice({
      type: 'err',
      text: `소속이 바뀐 선수(${dropped.join(', ')})를 트레이드 협상 테이블에서 제외했습니다. 조건을 다시 확인해 주세요.`,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [career, targetTeam, giveIds, receiveIds]);

  const foreignSlots = useMemo(
    () => getForeignSlotCounts(career, career.playerTeamId),
    [career]
  );
  const asiaQuotaLimit = useMemo(
    () => getActiveKboRuleModifiers(career).asiaQuotaLimit,
    [career]
  );
  const fullForeignMarket = useMemo(() => getForeignScoutMarket(career), [career]);
  const visibleForeignMarket = fullForeignMarket.filter(
    (c) => foreignMarketFilter === '전체' || c.category === foreignMarketFilter
  );
  const recommendedForeign = getRecommendedForeignCandidateId(career, fullForeignMarket, {
    fogOfWarScouting,
  });

  const handleOneClickDomesticSign = (playerId: string) => {
    const target = career.players[playerId];
    if (!target) return;
    const isWinterRenewal = career.phase === 'OFFSEASON';
    const quote = isWinterRenewal
      ? quoteWinterDomesticSalaryRenewal(career, target)
      : generateAiDomesticContract(target);
    const preview = previewContractSalaryCapImpact(career, {
      title: isWinterRenewal
        ? `${target.name} ${targetSeasonForDomestic}시즌 단년 연봉 재계약 승인 (연봉 ${formatKrwBillionKorean(quote.annualSalaryBillion)})`
        : `${target.name} 국내 계약 승인 (${quote.years}년 총액 ${formatKrwBillionKorean(quote.totalBillion)})`,
      items: [
        {
          existingPlayerId: target.id,
          playerName: target.name,
          category: '국내',
          years: quote.years,
          annualSalaryBillion: quote.annualSalaryBillion,
          signingBonusBillion: quote.signingBonusBillion,
          cashRequiredNowBillion: quote.signingBonusBillion,
        },
      ],
    });
    setPendingContract({
      preview,
      confirmLabel: isWinterRenewal ? '단장 승인 · 단년 연봉 재계약 확정' : '단장 승인 · 계약 확정',
      execute: () => {
        try {
          setNotice(null);
          const { nextCareer, backupSnapshot } = isWinterRenewal
            ? renewWinterDomesticSingleYearSalary(career, playerId)
            : signDomesticContractOneClick(career, playerId);
          onUpdateCareer(nextCareer, backupSnapshot);
          const p = nextCareer.players[playerId];
          const summaryText = formatKrwContractSummary({
            years: p.contract.years,
            totalBillion: p.contract.totalValue,
            annualSalaryBillion: p.contract.annualSalary,
            signingBonusBillion: p.contract.signingBonus,
            startSeason: p.contract.startSeason ?? nextCareer.season,
          });
          setNotice({
            type: 'ok',
            text: isWinterRenewal
              ? `${p.name} ${targetSeasonForDomestic}시즌 단년 연봉 재계약 완료 — 연봉 ${formatKrwBillionKorean(p.contract.annualSalary)}`
              : `${p.name} 계약 체결 완료 — ${summaryText}`,
          });
        } catch (err) {
          setNotice({ type: 'err', text: err instanceof Error ? err.message : '계약 체결 오류' });
        }
      },
    });
  };

  const handleAutoSignAllPending = () => {
    const sorted = [...pendingDomestic].sort((a, b) => b.ability - a.ability);
    if (sorted.length === 0) return;
    const isWinterRenewal = career.phase === 'OFFSEASON';
    let remainingCash = cashBalance ?? Number.POSITIVE_INFINITY;
    const batchItems: Parameters<typeof previewContractSalaryCapImpact>[1]['items'] = [];
    for (const p of sorted) {
      const q = isWinterRenewal
        ? quoteWinterDomesticSalaryRenewal(career, p)
        : generateAiDomesticContract(p);
      if (q.signingBonusBillion <= remainingCash) {
        batchItems.push({
          existingPlayerId: p.id,
          playerName: p.name,
          category: '국내',
          years: q.years,
          annualSalaryBillion: q.annualSalaryBillion,
          signingBonusBillion: q.signingBonusBillion,
          cashRequiredNowBillion: q.signingBonusBillion,
        });
        remainingCash -= q.signingBonusBillion;
      }
    }
    if (batchItems.length === 0) {
      setNotice({ type: 'err', text: '현재 보유 자금으로 일괄 체결할 수 있는 미계약 선수가 없습니다.' });
      return;
    }
    const preview = previewContractSalaryCapImpact(career, {
      title: isWinterRenewal
        ? `${targetSeasonForDomestic}시즌 미타결 국내 보류선수 ${batchItems.length}명 단년 연봉 일괄 재계약`
        : `미계약 국내 선수 ${batchItems.length}명 일괄 계약 승인`,
      items: batchItems,
    });
    setPendingContract({
      preview,
      confirmLabel: isWinterRenewal
        ? `단장 승인 · ${batchItems.length}명 단년 연봉 일괄 재계약`
        : `단장 승인 · ${batchItems.length}명 일괄 확정`,
      execute: () => {
        try {
          setNotice(null);
          const { nextCareer, backupSnapshot } = autoSignAiPendingDomesticContracts(career);
          onUpdateCareer(nextCareer, backupSnapshot);
          setNotice({
            type: 'ok',
            text: isWinterRenewal
              ? `${targetSeasonForDomestic}시즌 미타결 국내 보류선수 ${batchItems.length}명의 단년 연봉 재계약을 일괄 완료했습니다.`
              : '보유 자금 한도 내에서 우선순위로 미계약 국내 선수 계약을 일괄 체결했습니다.',
          });
        } catch (err) {
          setNotice({ type: 'err', text: err instanceof Error ? err.message : '일괄 체결 오류' });
        }
      },
    });
  };

  const handleSignForeign = (cand: VirtualForeignPoolItem) => {
    const krw = usdToKrwBillion(cand.suggestedTotalUsd);
    const bonusKrw = usdToKrwBillion(cand.suggestedSigningBonusUsd);
    const extraBlockingChecks: string[] = [];
    if (cand.category === '아시아쿼터' && cand.suggestedTotalUsd > 200000) {
      extraBlockingChecks.push('아시아쿼터 신규 계약 상한($200,000)을 초과했습니다.');
    }
    const replacePlayer = replaceId ? career.players[replaceId] : undefined;
    const effectiveReplaceId =
      replacePlayer && replacePlayer.category === cand.category ? replaceId : undefined;
    if (replacePlayer && replacePlayer.category !== cand.category) {
      extraBlockingChecks.push(
        `교체 지정된 ${replacePlayer.name}(${replacePlayer.category}) 선수는 ${cand.category} 슬롯과 구분되어 교체할 수 없습니다.`
      );
    }
    if (
      !effectiveReplaceId &&
      ((cand.category === '외국인' && foreignSlots.regularCount >= myForeignLimits.maxRegular) ||
        (cand.category === '아시아쿼터' && foreignSlots.asianCount >= asiaQuotaLimit))
    ) {
      extraBlockingChecks.push('보유 슬롯이 만석입니다. 동일 카테고리 기존 선수를 해지하거나 교체 지정하세요.');
    }
    const candHand = resolveForeignCandidateHandedness(cand);
    const preview = previewContractSalaryCapImpact(career, {
      title: `${cand.name} [${cand.category} · ${cand.position} · ${candHand.label}] 1년 영입 승인 ($${cand.suggestedTotalUsd.toLocaleString()})`,
      items: [
        {
          playerName: cand.name,
          category: cand.category,
          years: 1,
          annualSalaryBillion: usdToKrwBillion(cand.suggestedSalaryUsd),
          signingBonusBillion: bonusKrw,
          cashRequiredNowBillion: bonusKrw,
          isNewIncomingPlayer: true,
        },
      ],
      extraBlockingChecks,
    });
    setPendingContract({
      preview,
      confirmLabel: effectiveReplaceId ? '단장 승인 · 교체 영입 확정' : '단장 승인 · 외국인 영입 확정',
      execute: () => {
        try {
          setNotice(null);
          const { nextCareer, backupSnapshot } = signForeignCandidate(
            career,
            cand,
            replaceId || undefined
          );
          onUpdateCareer(nextCareer, backupSnapshot);
          setReplaceId('');
          const signedSeason =
            nextCareer.phase === 'OFFSEASON' && nextCareer.offseasonRolledOverSeason !== nextCareer.season
              ? nextCareer.season + 1
              : nextCareer.season;
          setNotice({
            type: 'ok',
            text: `${cand.name} [${cand.category}] 1년 총액 ${formatKrwBillionKorean(krw)} 계약 체결 완료 (${signedSeason}시즌 · $${cand.suggestedTotalUsd.toLocaleString()})`,
          });
        } catch (err) {
          setNotice({ type: 'err', text: err instanceof Error ? err.message : '외국인 영입 오류' });
        }
      },
    });
  };

  const handleRenewForeign = (playerId: string) => {
    const fp = career.players[playerId];
    if (!fp) return;
    try {
      setNotice(null);
      const quote = quoteForeignPlayerRenewal(career, fp);
      if (quote.alreadyRenewedForTarget) {
        setNotice({ type: 'ok', text: `${fp.name} 선수는 이미 ${quote.targetSeason}시즌 계약 유지(재계약)가 확정되었습니다.` });
        return;
      }
      const preview = previewContractSalaryCapImpact(career, {
        title: `${fp.name} [${fp.category}] ${quote.targetSeason}시즌 계약 유지(재계약) 승인 ($${quote.suggestedTotalUsd.toLocaleString()} · ${quote.adjustmentLabel}${career.phase === 'OFFSEASON' ? '' : ' · 시즌 종료 후 최종 성적이 더 좋으면 총액 인상'})`,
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
            const { nextCareer, backupSnapshot, quote: confirmed } = renewForeignPlayerContract(career, playerId);
            onUpdateCareer(nextCareer, backupSnapshot);
            setNotice({
              type: 'ok',
              text: `${fp.name} ${confirmed.targetSeason}시즌 계약 유지(재계약) 확정! (총액 $${confirmed.suggestedTotalUsd.toLocaleString()} · ${confirmed.adjustmentLabel})`,
            });
          } catch (err) {
            setNotice({ type: 'err', text: err instanceof Error ? err.message : '외국인 재계약 오류' });
          }
        },
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '외국인 재계약 견적 오류' });
    }
  };

  const handleReleaseForeign = (playerId: string) => {
    try {
      setNotice(null);
      const targetName = career.players[playerId]?.name ?? '선수';
      const { nextCareer, backupSnapshot } = releaseForeignPlayer(career, playerId);
      onUpdateCareer(nextCareer, backupSnapshot);
      if (replaceId === playerId) setReplaceId('');
      setNotice({
        type: 'ok',
        text: `${targetName} 선수와 계약을 해지했습니다. 빈 슬롯에 신규 외국인 영입이 가능합니다.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '계약 해지 오류' });
    }
  };

  const handleRefreshMarket = () => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = refreshVirtualForeignMarket(career);
      onUpdateCareer(nextCareer, backupSnapshot);
      const nextStatus = getForeignMarketRefreshStatus(nextCareer);
      setNotice({
        type: 'ok',
        text: `해외 스카우트 리포트를 갱신했습니다 (이번 시즌 남은 갱신 ${nextStatus.remaining}/${nextStatus.max}회).`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '해외 스카우트 마켓 갱신 제한에 도달했습니다.',
      });
    }
  };

  const handleSignTempInjuryForeign = (cand: VirtualForeignPoolItem, injuredOriginalId: string) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = signTempInjuryForeignCandidate(career, cand, injuredOriginalId);
      onUpdateCareer(nextCareer, backupSnapshot);
      setTempInjuryReplaceId('');
      setNotice({
        type: 'ok',
        text: `[6주 부상 대체 외인] ${cand.name} 단기 계약 완료! 일반 교체 횟수 차감 없이 투입되었습니다.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '6주 부상 대체 외국인 영입 오류',
      });
    }
  };

  const handleResolveTempForeign = (
    tempPlayerId: string,
    decision: 'return_original' | 'promote_temp'
  ) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot, message } = resolveTempInjuryForeign(
        career,
        tempPlayerId,
        decision
      );
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({ type: 'ok', text: message });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '6주 부상 대체 외인 처리 오류',
      });
    }
  };

  const handleEvaluateTrade = () => {
    const res = evaluateTradeProposal(
      career,
      targetTeam,
      giveIds,
      receiveIds,
      cashInclude,
      null,
      {
        receiveCashBillion: receiveCashInclude,
        giveDraftPicks,
        receiveDraftPicks,
        fogOfWarScouting,
      }
    );
    setTradeEval(res);
  };

  const handleAutoAdjustTradeCash = () => {
    const adj = computeSuggestedTradeCashAdjustment(
      career,
      targetTeam,
      giveIds,
      receiveIds,
      null,
      null,
      {
        fogOfWarScouting,
        giveDraftPicks,
        receiveDraftPicks,
      }
    );
    setCashInclude(adj.giveCashBillion);
    setReceiveCashInclude(adj.receiveCashBillion);
    setTradeEval(null);
    setNotice({
      type: adj.accepted ? 'ok' : 'err',
      text: adj.message,
    });
  };

  const handleExecuteTrade = (forceAcceptCounter = false) => {
    try {
      setNotice(null);
      let finalGive = [...giveIds];
      let finalCash = cashInclude;
      let finalReceiveCash = receiveCashInclude;
      let finalGivePicks = [...giveDraftPicks];
      if (forceAcceptCounter && tradeEval?.counterOffer) {
        if (tradeEval.counterOffer.extraCashBillion) {
          const extraNeed = tradeEval.counterOffer.extraCashBillion;
          if (finalReceiveCash > 0) {
            const cut = Math.min(finalReceiveCash, extraNeed);
            finalReceiveCash = Number((finalReceiveCash - cut).toFixed(1));
            const rem = Number((extraNeed - cut).toFixed(1));
            if (rem > 0) finalCash = Number(Math.min(10, finalCash + rem).toFixed(1));
          } else {
            finalCash = Number(Math.min(10, finalCash + extraNeed).toFixed(1));
          }
        }
        if (tradeEval.counterOffer.requestedPickRound) {
          const reqRound = tradeEval.counterOffer.requestedPickRound;
          const reqPick = resolveOwnedPickForRound(myOwnedDraftPicks, career.playerTeamId, reqRound);
          if (
            reqPick &&
            !finalGivePicks.some((p) => p.round === reqPick.round && p.originalTeamId === reqPick.originalTeamId)
          ) {
            finalGivePicks = [...finalGivePicks, reqPick];
          }
        }
        if (
          tradeEval.counterOffer.requestedPlayerId &&
          !finalGive.includes(tradeEval.counterOffer.requestedPlayerId)
        ) {
          finalGive = [...finalGive, tradeEval.counterOffer.requestedPlayerId];
        }
      }

      const { nextCareer, backupSnapshot } = executeTradeProposal(
        career,
        targetTeam,
        finalGive,
        receiveIds,
        finalCash,
        null,
        forceAcceptCounter,
        {
          receiveCashBillion: finalReceiveCash,
          giveDraftPicks: finalGivePicks,
          receiveDraftPicks,
        }
      );
      onUpdateCareer(nextCareer, backupSnapshot);
      setGiveIds([]);
      setReceiveIds([]);
      setCashInclude(0);
      setReceiveCashInclude(0);
      setGiveDraftPicks([]);
      setReceiveDraftPicks([]);
      setTradeEval(null);
      setNotice({
        type: 'ok',
        text: `${KBO_TEAMS[targetTeam].name}와의 ${forceAcceptCounter ? '역제안 수락 ' : ''}트레이드가 공식 체결되었습니다.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '트레이드 실행 오류' });
    }
  };

  const handleExerciseOption = (playerId: string, exercise: boolean) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = exercisePlayerOption(career, playerId, exercise);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        type: 'ok',
        text: `${career.players[playerId]?.name} 계약 옵션 ${exercise ? '실행' : '미실행(FA 전환)'} 처리 완료`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '옵션 처리 오류' });
    }
  };

  const handleDispatchScout = (region: ScoutDispatchMission['region']) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = dispatchOverseasScout(career, region);
      onUpdateCareer(nextCareer, backupSnapshot);
      const mission = nextCareer.scoutMissions?.[0];
      const found = mission?.discoveredCandidate;
      const regionLabel = region.replace('NPB', 'JPB');
      if (mission?.status === '완료' && found) {
        // 발굴된 후보가 검색·필터에 가려지지 않도록 초기화
        setForeignMarketFilter('전체');
        setForeignHandFilter('전체');
        setForeignSearch('');
        setNotice({
          type: 'ok',
          text: `${regionLabel} 파견 완료 — ${found.name}(${found.position} · ${found.category}) 발굴! 아래 마켓 맨 위에서 영입할 수 있습니다.`,
        });
      } else {
        const left = Math.max(1, (mission?.completedRound ?? 0) - nextCareer.gamesPlayed);
        setNotice({
          type: 'ok',
          text: `${regionLabel} 스카우트가 출발했습니다. 시즌 중에는 바로 도착하지 않고 ${left}경기 뒤 발굴한 후보가 마켓 맨 위에 등록됩니다.`,
        });
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '해외 스카우트 파견 오류' });
    }
  };

  const currentDateIso = getCurrentCareerDate(career).isoDate;

  const handleApplyWaiver = (waiverId: string) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = submitWaiverClaimApplication(career, waiverId);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        type: 'ok',
        text: '7일 웨이버 영입 신청이 접수되었습니다. 마감 시점에 복수 구단 경합이 있으면 하위 순위 구단에 우선권이 부여됩니다.',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '웨이버 영입 신청 실패' });
    }
  };

  const handleSignUnclaimedFa = (itemId: string) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = signUnclaimedFreeAgent(career, itemId);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        type: 'ok',
        text: '자유계약선수 영입이 확정되어 2군 선수단에 합류했습니다.',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '자유계약선수 영입 실패' });
    }
  };

  const handleReleaseWaiver = (playerId: string) => {
    try {
      setNotice(null);
      const pl = career.players[playerId];
      if (pl && pl.rosterTier === '육성') {
        const { nextCareer, backupSnapshot } = releaseDevelopmentalPlayer(career, playerId);
        onUpdateCareer(nextCareer, backupSnapshot);
        setNotice({
          type: 'ok',
          text: `${pl.name} 육성선수를 자유계약으로 방출 처리했습니다.`,
        });
        return;
      }
      if (pl && (pl.category === '외국인' || pl.category === '아시아쿼터')) {
        const { nextCareer, backupSnapshot } = releaseForeignPlayer(career, playerId);
        onUpdateCareer(nextCareer, backupSnapshot);
        setNotice({
          type: 'ok',
          text: `${pl.name} 외국인 선수 계약을 해지(웨이버 공시)했습니다.`,
        });
        return;
      }
      const { nextCareer, backupSnapshot } = releaseDomesticPlayerToWaiver(career, playerId);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        type: 'ok',
        text: `${pl?.name ?? '국내 선수'}을(를) 선수단에서 제외하고 7일간 웨이버 공시했습니다.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '방출 실패' });
    }
  };

  const renderFaMarketPanel = (kind: 'official' | 'released') => {
    const isReleased = kind === 'released';
    const market = isReleased ? releasedFreeAgents : officialExternalFa;
    const query = isReleased ? freeAgentSearch : faSearch;
    const setQuery = isReleased ? setFreeAgentSearch : setFaSearch;
    const filtered = market.filter((item) =>
      matchesQuery(
        query,
        item.player.name,
        item.player.position,
        KBO_TEAMS[item.player.teamId]?.name,
        KBO_TEAMS[item.player.teamId]?.shortName,
        isReleased ? '무소속' : item.grade
      )
    );
    const negotiations =
      career.faCompetition?.season === getFaMarketCycleSeason(career)
        ? career.faCompetition.negotiations
        : undefined;
    return (
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md overflow-hidden text-xs">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold">
                {isReleased
                  ? '무소속 선수 시장 (방출 자유계약 · 보상 없음)'
                  : '외부 FA 시장 (A·B·C등급 보상 규정 · 에이전트 경쟁 협상)'}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isReleased
                  ? '구단에서 방출되어 소속이 없는 선수입니다. FA 자격 선수가 아니므로 보상선수·보상금이 없고 외부 FA 영입 한도에도 포함되지 않습니다.'
                  : '고액 연봉만으로 무조건 계약되지 않으며 에이전트 성향(우승권·대형시장·장기보장)과 타 구단 경쟁 입찰이 반영됩니다.'}
              </p>
            </div>
            <span className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-stats font-bold">
              표시 {filtered.length}명 / {isReleased ? '무소속' : '등록'} {market.length}명
            </span>
          </div>
          {market.length > 0 && (
            <div className="relative max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isReleased ? '선수명 · 전 소속팀 · 포지션 검색' : 'FA 선수명 · 원소속팀 · 포지션 · 등급 검색'
                }
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          )}
        </div>

        {market.length === 0 ? (
          <p className="text-slate-500 py-6 text-center">
            {isReleased ? '현재 무소속 선수가 없습니다.' : '현재 계약 가능한 외부 FA 대상 선수가 없습니다.'}
          </p>
        ) : filtered.length === 0 ? (
          <p className="text-slate-500 py-6 text-center">
            검색 조건에 해당하는 {isReleased ? '무소속' : '외부 FA'} 선수가 없습니다.
          </p>
        ) : (
          <div className="max-h-[520px] overflow-y-auto overscroll-contain px-4 divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((item) => (
              <FaMarketOfferRow
                key={item.player.id}
                mode="external"
                career={career}
                fogOfWarScouting={fogOfWarScouting}
                salaryCap={salaryCap}
                item={item}
                neg={negotiations?.[item.player.id]}
                isFranchiseStar={faFranchiseStarIds.has(item.player.id)}
                onSelectPlayer={onSelectPlayer}
                onUpdateCareer={onUpdateCareer}
                onNotice={handleSetNotice}
                onOpenPendingContract={handleOpenPendingContract}
                onOpenLongTermNegotiation={handleOpenLongTermNegotiation}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold">계약 · FA · 트레이드 · 웨이버 센터</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            국내·FA·외국인({myForeignLimits.maxRegular}+{asiaQuotaLimit})·감독·코치 계약, KBO 공식 트레이드 및 웨이버 시장을 한 화면에서 통합 운영합니다.
          </p>
        </div>

        <div className="flex flex-wrap rounded border border-slate-200 dark:border-slate-700 overflow-hidden text-xs self-start">
          {[
            { id: 'contracts', label: `국내 계약 (${pendingDomestic.length})`, icon: FileSignature },
            { id: 'fa', label: `FA · 해외복귀 (${myDepartedFa.length + officialExternalFa.length})`, icon: Sparkles },
            { id: 'free', label: `무소속 (${releasedFreeAgents.length})`, icon: UserCheck },
            { id: 'foreign', label: `외국인(${myForeignLimits.maxRegular}+${asiaQuotaLimit})`, icon: Globe2 },
            { id: 'coaches', label: '감독 · 코치 (FA)', icon: UserCheck },
            {
              id: 'trade',
              label:
                pendingIncomingTrades.length > 0
                  ? `트레이드 (제안 ${pendingIncomingTrades.length})`
                  : isTradeClosed
                  ? '트레이드 (폐쇄)'
                  : '트레이드',
              icon: ArrowLeftRight,
            },
            {
              id: 'waiver',
              label: `웨이버 시장 (${(career.waiverPool ?? []).length})`,
              icon: UserMinus,
            },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as TransactionsSubTab)}
                className={`px-3 py-1.5 font-semibold flex items-center gap-1.5 ${
                  subTab === t.id
                    ? 'team-accent-bg'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Budget Cap & Salary Cap Status Strip */}
      {(subTab === 'contracts' || subTab === 'fa' || subTab === 'free' || subTab === 'foreign') && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold">
            <Wallet className="w-4 h-4 text-emerald-600" />
            <span>계약 가능 보유 자금:</span>
            <span className="font-mono-stats text-sm text-emerald-700 dark:text-emerald-400">
              {cashBalance === null ? '기본 운영자금 미편성' : `${cashBalance.toFixed(2)}억 원`}
            </span>
          </div>
          <span className="text-[11px] font-mono-stats text-slate-600 dark:text-slate-300">
            경쟁균형세 {salaryCap.teamTop40PayrollBillion.toFixed(2)}억 / {formatManwonKorean(salaryCap.capManwon)}
            {salaryCap.franchiseExceptionPlayerName
              ? ` · 예외 ${salaryCap.franchiseExceptionPlayerName}(-50%)`
              : ''}
            {salaryCap.overCapBillion > 0
              ? ` · 초과 +${salaryCap.overCapBillion.toFixed(2)}억 (예상 제재금 ${salaryCap.luxuryTaxBillion.toFixed(2)}억 · ${salaryCap.luxuryTaxRatePct}%)`
              : salaryCap.floorEnabled && salaryCap.underFloorBillion > 0
              ? ` · 하한 미달 -${salaryCap.underFloorBillion.toFixed(2)}억`
              : ' · 상한 이내'}
          </span>
        </div>
      )}

      {notice && (
        <div
          className={`p-3 rounded border text-xs font-medium ${
            notice.type === 'err'
              ? 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {subTab === 'coaches' && (
        <CoachesManagementPanel career={career} onUpdateCareer={onUpdateCareer} />
      )}

      {/* TAB: FA Market (A/B/C Grades + Agent Negotiation + 20/25 Protection Roster) & Overseas Returnees */}
      {subTab === 'free' && renderFaMarketPanel('released')}

      {subTab === 'fa' && (() => {
        const faCycleSeason = getFaMarketCycleSeason(career);
        const faComp = career.faCompetition?.season === faCycleSeason ? career.faCompetition : undefined;
        const userAutoBidOn = faComp?.autoBidForUserClub !== false;
        const activeBiddingClubCount = clubBidSummaries.filter((c) => c.activeBidCount > 0).length;
        const totalOpenBids = clubBidSummaries.reduce((sum, c) => sum + c.activeBidCount, 0);
        const pendingUserApprovals = Object.values(faComp?.negotiations ?? {}).filter((n) => {
          if (n.status !== '단장승인대기' || n.pendingWinnerTeamId !== career.playerTeamId) return false;
          const pl = career.players[n.playerId];
          if (!pl || pl.rosterTier === '해외이적' || pl.rosterTier === '은퇴' || pl.rosterTier === '제외후보') {
            return false;
          }
          if (pl.signedAsFaSeason === faCycleSeason) return false;
          if (pl.rosterTier !== 'FA' && pl.contract.status === '확정' && (pl.contract.endSeason ?? 0) >= faCycleSeason) {
            return false;
          }
          return true;
        });
        const leagueClubCount = getActiveTeamIds(career).length;
        const aiClubCount = Math.max(1, leagueClubCount - 1);
        return (
        <div className="space-y-4 text-xs">
          {/* FA 시장 vs APB 포스팅 구분 안내 배너 */}
          <div className="px-3.5 py-2.5 rounded-md border border-sky-500/35 bg-sky-500/5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="text-slate-700 dark:text-slate-300">
              <strong className="text-sky-700 dark:text-sky-300">FA 시장 (자유계약 · 해외 FA)</strong>은 FA 자격 취득 선수의 국내/APB 자유 협상(이적료 없음 · 해외 FA 복귀 시 전 구단 자유 계약) 공간입니다. 구단 보유 7시즌 선수의 <strong>APB 포스팅(구단 승인 · 이적료 수취 · 복귀 시 원소속 단독)</strong>은 별도 메뉴에서 진행합니다.
            </div>
            {onOpenPosting && (
              <button
                type="button"
                onClick={onOpenPosting}
                className="px-2.5 py-1 rounded border border-orange-500/50 bg-orange-500/10 hover:bg-orange-500/20 text-orange-700 dark:text-orange-300 font-bold shrink-0 cursor-pointer"
              >
                APB 포스팅 관리 →
              </button>
            )}
          </div>

          {/* 리그 전체 구단 FA 영입 경쟁 컨트롤 & 외부 FA 한도 현황 */}
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold flex items-center gap-2 flex-wrap">
                  <span>{faCycleSeason} KBO {leagueClubCount}개 구단 FA 자동 입찰 · 경쟁 현황 (라운드 {faComp?.round ?? 1})</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono-stats">
                    {activeBiddingClubCount}/{leagueClubCount}개 구단 입찰 중 · 총 {totalOpenBids}건
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  KBO 전체 {leagueClubCount}개 구단이 예산·샐러리캡·포지션 필요도·능력치를 평가해 FA 선수에게 자동으로 입찰합니다. 우리 구단 자동 입찰이 낙찰되어도 단장 최종 승인 전에는 계약이 자동 체결되지 않습니다.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono-stats text-[11px] font-bold">
                  외부 FA 한도 ({faCycleSeason}) {myExternalFaCount}/{MAX_EXTERNAL_FA_PER_CLUB}명
                </span>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const nextEnabled = !userAutoBidOn;
                      const res = setUserClubAutoFaBidEnabled(career, nextEnabled);
                      onUpdateCareer(res.nextCareer, res.backupSnapshot);
                      setNotice({
                        type: 'ok',
                        text: nextEnabled
                          ? `우리 구단 FA 자동 입찰을 활성화했습니다. (${leagueClubCount}개 구단 전원 자동 입찰 참여 · 최종 체결은 단장 승인 필수)`
                          : `우리 구단 FA 자동 입찰을 해제했습니다. (수동 입찰 유지 · AI ${aiClubCount}개 구단 자동 입찰은 계속 작동)`,
                      });
                    } catch (err) {
                      setNotice({ type: 'err', text: err instanceof Error ? err.message : '자동 입찰 설정 오류' });
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded border font-bold text-[11px] cursor-pointer ${
                    userAutoBidOn
                      ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                  title={`우리 구단도 AI ${aiClubCount}개 구단과 함께 자동 입찰에 참여할지 전환합니다`}
                >
                  우리 구단 자동 입찰 {userAutoBidOn ? 'ON' : 'OFF'}
                </button>
                {onOpenLeagueAcquisitions && (
                  <button
                    type="button"
                    onClick={onOpenLeagueAcquisitions}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold text-[11px]"
                  >
                    전체 구단 영입 현황
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const res = advanceFaCompetitionRound(career);
                      onUpdateCareer(res.nextCareer, res.backupSnapshot);
                      const parts: string[] = [];
                      if (res.signedSummaries.length > 0) {
                        parts.push(`타 구단 FA 확정 ${res.signedSummaries.length}건 (${res.signedSummaries.slice(0, 2).join(', ')})`);
                      }
                      if (res.pendingUserApprovals.length > 0) {
                        parts.push(`우리 구단 최종 승인 대기 ${res.pendingUserApprovals.length}건`);
                      }
                      setNotice({
                        type: 'ok',
                        text:
                          parts.length > 0
                            ? `FA 협상 라운드 진행 완료 — ${parts.join(' · ')}`
                            : `FA 협상 라운드 진행 완료 — ${leagueClubCount}개 구단 입찰 조건이 갱신되었습니다.`,
                      });
                    } catch (err) {
                      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'FA 협상 진행 오류' });
                    }
                  }}
                  className="px-3 py-1.5 rounded team-accent-btn font-bold text-[11px] flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{leagueClubCount}구단 FA 입찰 1라운드 진행</span>
                </button>
              </div>
            </div>

            {/* 리그 전체 구단 실시간 자동 입찰 참여 현황판 */}
            <div className={`grid grid-cols-2 sm:grid-cols-5 ${leagueClubCount >= 11 ? 'lg:grid-cols-11' : 'lg:grid-cols-10'} gap-1.5 pt-1`}>
              {clubBidSummaries.map((c) => (
                <div
                  key={c.teamId}
                  className={`px-2 py-1.5 rounded border text-center space-y-0.5 ${
                    c.isUserClub
                      ? 'team-accent-border team-accent-soft'
                      : c.activeBidCount > 0
                      ? 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/60'
                      : 'border-slate-200/70 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-950/30 opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1">
                    <TeamLogo teamId={c.teamId} size="xs" />
                    <span className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                      {KBO_TEAMS[c.teamId].shortName}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono-stats font-bold text-orange-600 dark:text-amber-400">
                    입찰 {c.activeBidCount}건
                  </div>
                  <div className="text-[9px] font-mono-stats text-slate-500 dark:text-slate-400">
                    외부 {c.externalSignings}/{MAX_EXTERNAL_FA_PER_CLUB}
                    {c.isUserClub ? (c.autoBidActive ? ' · 자동' : ' · 수동') : ''}
                  </div>
                </div>
              ))}
            </div>

            {/* 해외 FA → MLB 직접 진출 협상 / 확정 현황 */}
            {(() => {
              const allNegs = Object.values(faComp?.negotiations ?? {});
              const activeMlbNegs = allNegs.filter(
                (n) => n.status !== '계약완료' && n.mlbStatus === 'MLB제안접수' && Boolean(n.mlbOffer)
              );
              const signedMlbNegs = allNegs.filter(
                (n) => n.mlbStatus === 'MLB진출확정' && Boolean(n.signedMlbTeam)
              );
              if (activeMlbNegs.length === 0 && signedMlbNegs.length === 0) return null;
              return (
                <div className="p-3 rounded border border-sky-500/45 bg-sky-500/10 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-sky-900 dark:text-sky-200">
                      해외 FA → APB 직접 진출 현황 (제안 {activeMlbNegs.length}건 · 진출 확정 {signedMlbNegs.length}명)
                    </div>
                    <span className="text-[10px] text-sky-800/80 dark:text-sky-300/80">
                      포스팅 외 나머지 해외 FA 선수는 구단 승인 없이 APB 오퍼를 비교해 직접 진출합니다
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeMlbNegs.map((n) => {
                      const offer = n.mlbOffer!;
                      const meta = getMlbClubMeta(offer.mlbTeam);
                      return (
                        <button
                          key={`mlb-offer-${n.playerId}`}
                          type="button"
                          onClick={() => onSelectPlayer?.(n.playerId)}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-sky-500/50 bg-white dark:bg-slate-900 text-[11px] hover:border-sky-400"
                        >
                          <MlbTeamLogo teamName={offer.mlbTeam} size="xs" />
                          <span className="font-bold">{n.playerName}</span>
                          <span className="font-mono-stats text-sky-700 dark:text-sky-300 font-bold">
                            {meta.koreanName} {offer.years}년 ${offer.guaranteedUsdMillions}M 제안
                          </span>
                        </button>
                      );
                    })}
                    {signedMlbNegs.map((n) => {
                      const mlbTeam = n.signedMlbTeam!;
                      const meta = getMlbClubMeta(mlbTeam);
                      return (
                        <button
                          key={`mlb-signed-${n.playerId}`}
                          type="button"
                          onClick={() => onSelectPlayer?.(n.playerId)}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-emerald-500/50 bg-emerald-500/10 text-[11px] hover:border-emerald-400"
                        >
                          <MlbTeamLogo teamName={mlbTeam} size="xs" />
                          <span className="font-bold">{n.playerName}</span>
                          <span className="font-mono-stats text-emerald-700 dark:text-emerald-300 font-bold">
                            {meta.koreanName} {n.signedYears ?? 2}년 ${n.signedMlbUsdMillions ?? 10}M 확정
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* 단장 최종 승인 대기 배너 (사용자 구단 자동 체결 금지 보장) */}
            {pendingUserApprovals.length > 0 && (
              <div className="p-3 rounded border border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
                <div className="font-extrabold text-emerald-800 dark:text-emerald-300">
                  단장 최종 계약 승인 대기 ({pendingUserApprovals.length}명) — 승인 시 즉시 계약 체결 및 타 구단 입찰 마감
                </div>
                {pendingUserApprovals.map((neg) => {
                  const myBid = neg.bids.find((b) => b.teamId === career.playerTeamId);
                  if (!myBid) return null;
                  return (
                    <div
                      key={neg.playerId}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded bg-white dark:bg-slate-900 border border-emerald-400/40"
                    >
                      <div>
                        <span className="font-extrabold">{neg.playerName}</span>{' '}
                        <span className="font-mono-stats text-emerald-700 dark:text-emerald-400 font-bold">
                          {myBid.years}년 총액 {myBid.totalBillion.toFixed(1)}억
                        </span>{' '}
                        <span className="text-[11px] text-slate-500">
                          (
                          {myBid.isOriginalClub
                            ? '원소속 재계약 · 보상 없음'
                            : career.players[neg.playerId]?.releasedAfter2026
                            ? '무소속 자유계약 · 보상 없음'
                            : `외부 FA ${neg.faGrade}등급`}
                          )
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const res = declinePendingUserFaApproval(career, neg.playerId);
                            onUpdateCareer(res.nextCareer, res.backupSnapshot);
                            setNotice({ type: 'ok', text: `${neg.playerName} FA 입찰을 철회했습니다.` });
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                        >
                          입찰 철회
                        </button>
                        <button
                          type="button"
                          disabled={
                            Boolean(career.pendingFaProtection) &&
                            !myBid.isOriginalClub &&
                            (neg.formerTeamId ??
                              career.players[neg.playerId]?.formerTeamId ??
                              career.players[neg.playerId]?.teamId) !== career.playerTeamId
                          }
                          onClick={() => {
                            const targetPlayer = career.players[neg.playerId];
                            if (!targetPlayer) return;
                            const isOrig =
                              (neg.formerTeamId ?? targetPlayer.formerTeamId ?? targetPlayer.teamId) ===
                              career.playerTeamId;
                            const isReleasedFreeAgent = Boolean(targetPlayer.releasedAfter2026);
                            const exactBreakdown = calculateExactFaContractBreakdown(
                              myBid.totalBillion,
                              myBid.years,
                              {
                                age: targetPlayer.age,
                                injuryHistoryCount: targetPlayer.injuryHistoryCount,
                                season: career.season,
                              }
                            );
                            const matchedExt = !isOrig
                              ? getExternalFaMarket(career).find((x) => x.player.id === neg.playerId)
                              : undefined;
                            const cComp =
                              !isOrig && !isReleasedFreeAgent && (matchedExt?.grade ?? neg.faGrade) === 'C'
                                ? (matchedExt?.cashCompBillion ?? 0)
                                : 0;
                            const preview = previewContractSalaryCapImpact(career, {
                              title: `${targetPlayer.name} ${isOrig ? '원소속 FA' : '외부 FA'} 최종 계약 승인 (${exactBreakdown.years}년 ${exactBreakdown.totalBillion.toFixed(1)}억 원)`,
                              items: [
                                {
                                  existingPlayerId: targetPlayer.id,
                                  playerName: targetPlayer.name,
                                  category: '국내',
                                  years: exactBreakdown.years,
                                  annualSalaryBillion: exactBreakdown.annualSalaryBillion,
                                  signingBonusBillion: exactBreakdown.signingBonusBillion,
                                  incentiveTotalBillion: exactBreakdown.optionTotalBillion,
                                  optionBonusExpectedBillion: Number(
                                    (exactBreakdown.optionTotalBillion / Math.max(1, exactBreakdown.years)).toFixed(2)
                                  ),
                                  cashRequiredNowBillion: exactBreakdown.signingBonusBillion,
                                  extraCompensationBillion: cComp,
                                },
                              ],
                            });
                            setPendingContract({
                              preview,
                              confirmLabel: '단장 최종 FA 계약 확정 승인',
                              execute: () => {
                                try {
                                  setNotice(null);
                                  const res = signExternalFaPlayer(
                                    career,
                                    neg.playerId,
                                    myBid.years,
                                    myBid.totalBillion,
                                    { fromPendingApproval: true }
                                  );
                                  if (res.accepted) {
                                    setProtectedSelection([]);
                                  }
                                  onUpdateCareer(res.nextCareer, res.backupSnapshot);
                                  setNotice({ type: res.accepted ? 'ok' : 'err', text: res.message });
                                } catch (err) {
                                  setNotice({
                                    type: 'err',
                                    text: err instanceof Error ? err.message : 'FA 최종 승인 오류',
                                  });
                                }
                              },
                            });
                          }}
                          className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold"
                        >
                          단장 최종 계약 승인
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending FA Compensation Protection Roster Panel (#27 · KBO 자동 제외 규정 + 3일 기한 + AI 추천) */}
          {career.pendingFaProtection && (() => {
            const pending = career.pendingFaProtection!;
            const faPool = buildTeamFaProtectionPool(career, career.playerTeamId, {
              faSeason: faCycleSeason,
              signedPlayerId: pending.signedPlayerId,
              grade: pending.faGrade,
            });
            const limit = faPool.protectionLimit;
            const eligibleIdSet = new Set(faPool.selectableEligible.map((p) => p.id));
            const aiRecommendedSet = new Set(
              faPool.selectableEligible.slice(0, limit).map((p) => p.id)
            );
            const validSelected = Array.from(new Set(protectedSelection.filter((id) => eligibleIdSet.has(id)))).slice(0, limit);
            const isAtLimit = validSelected.length >= limit;
            return (
              <div className="border border-amber-500/70 bg-amber-50/70 dark:bg-amber-950/30 rounded-md p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-amber-800 dark:text-amber-300">
                        FA {pending.faGrade}등급 보상선수 보호명단 제출 필수 ({pending.signedPlayerName} 영입)
                      </span>
                      {pending.submissionDeadlineDate && (
                        <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold font-mono-stats">
                          제출 마감: {pending.submissionDeadlineDate} (3일 이내)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      {KBO_TEAMS[pending.fromTeamId].name}에 제출할 보호선수 최대{' '}
                      <strong>{limit}명</strong>을 직접 선택하세요 ({faPool.ruleSummary}).
                      <br />
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        당해 FA 선수·신인·외국인/아시아쿼터·군보류·FA 보상 이적자({faPool.autoExempt.length}명)는 자동 제외(보호)되어 {limit}인 정원에 미포함되며 지명 불가합니다.
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const autoIds = faPool.selectableEligible
                          .slice(0, limit)
                          .map((p) => p.id);
                        setProtectedSelection(autoIds);
                      }}
                      className="px-2.5 py-1.5 rounded border border-amber-600/60 bg-white dark:bg-slate-900 font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                    >
                      AI 추천 상위 {limit}인 일괄 선택
                    </button>
                    {validSelected.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setProtectedSelection([])}
                        className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        초기화
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const { nextCareer, backupSnapshot, takenPlayerName, cashPaidBillion, cashOnlyChosen } =
                            confirmFaProtectionList(career, validSelected);
                          onUpdateCareer(nextCareer, backupSnapshot);
                          setProtectedSelection([]);
                          setNotice({
                            type: 'ok',
                            text: takenPlayerName
                              ? `보호명단 제출 완료 — ${KBO_TEAMS[pending.fromTeamId].shortName} 구단이 보상선수로 ${takenPlayerName} 지명 (+보상금 ${cashPaidBillion.toFixed(1)}억 정산)`
                              : cashOnlyChosen
                              ? `보호명단 제출 완료 — ${KBO_TEAMS[pending.fromTeamId].shortName} 구단이 보상선수 대신 금전 보상(${cashPaidBillion.toFixed(1)}억)을 선택했습니다.`
                              : `보호명단 제출 및 금전 보상(${cashPaidBillion.toFixed(1)}억) 정산 완료`,
                          });
                        } catch (err) {
                          setNotice({ type: 'err', text: err instanceof Error ? err.message : '보호명단 오류' });
                        }
                      }}
                      className="px-3.5 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                    >
                      보호명단 최종 제출 ({validSelected.length}/{limit})
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={protectionSearch}
                      onChange={(e) => setProtectionSearch(e.target.value)}
                      placeholder="보호명단 선수 이름·포지션 검색"
                      className="w-full pl-8 pr-2.5 py-1 text-xs rounded border border-amber-400/60 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <span className="text-[11px] font-mono-stats text-amber-800 dark:text-amber-300 font-semibold">
                    보호 선택 {validSelected.length}/{limit}명 · 선택 가능 대상{' '}
                    {faPool.selectableEligible.length}명 · 자동 제외 {faPool.autoExempt.length}명
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-72 overflow-y-auto overscroll-contain pr-1">
                  {faPool.selectableEligible
                    .filter((p) => matchesQuery(protectionSearch, p.name, p.position, p.rosterTier))
                    .map((p) => {
                      const checked = validSelected.includes(p.id);
                      const isAiRec = aiRecommendedSet.has(p.id);
                      const disabledByLimit = !checked && isAtLimit;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={disabledByLimit}
                          onClick={() =>
                            setProtectedSelection((prev) => {
                              const cleaned = Array.from(new Set(prev.filter((id) => eligibleIdSet.has(id))));
                              return checked
                                ? cleaned.filter((id) => id !== p.id)
                                : cleaned.length < limit
                                  ? [...cleaned, p.id]
                                  : cleaned;
                            })
                          }
                          className={`text-left px-2.5 py-2 rounded border text-[11px] transition-colors ${
                            checked
                              ? 'border-indigo-600 bg-indigo-600 text-white font-bold'
                              : disabledByLimit
                              ? 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/40 text-slate-400 cursor-not-allowed'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-400 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-bold">
                              {p.name} ({formatCompactPlayerPosition(p, 1)} · {p.age}세)
                            </span>
                            <span className="flex items-center gap-1 shrink-0">
                              {isAiRec && (
                                <span
                                  className={`px-1 py-px rounded text-[9px] font-bold ${
                                    checked
                                      ? 'bg-white/20 text-white'
                                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  AI 추천
                                </span>
                              )}
                              <span className="font-mono-stats font-bold">
                                {p.ability}/{p.potential}
                              </span>
                            </span>
                          </div>
                          <div className="text-[10px] opacity-85 font-mono-stats mt-0.5 flex items-center justify-between gap-1">
                            <span>연봉 {p.contract.annualSalary.toFixed(1)}억 · {p.rosterTier}</span>
                            <span className="truncate">{formatFaPlayerSeasonStatsBrief(p)}</span>
                          </div>
                        </button>
                      );
                    })}
                </div>

                {faPool.autoExempt.length > 0 && (
                  <div className="pt-2.5 border-t border-amber-400/40 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      <span className="inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        규정상 자동 보호(제외) 선수 ({faPool.autoExempt.length}명) — 보호 정원({limit}명) 미포함 · 선택 버튼 비활성화 · 보상 지명 불가
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-40 overflow-y-auto overscroll-contain pr-1">
                      {faPool.autoExempt
                        .filter((item) =>
                          matchesQuery(
                            protectionSearch,
                            item.player.name,
                            item.player.position,
                            item.exemptCategory ?? '',
                            item.reason
                          )
                        )
                        .map((item) => (
                          <button
                            key={item.player.id}
                            type="button"
                            disabled
                            aria-disabled="true"
                            title={item.reason}
                            className="text-left px-2 py-1.5 rounded border border-emerald-500/35 bg-emerald-500/10 text-[10px] text-emerald-900 dark:text-emerald-200 opacity-80 cursor-not-allowed select-none"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold truncate">
                                {item.player.name} ({item.player.position})
                              </span>
                              <span className="px-1 py-px rounded bg-emerald-600/20 font-bold shrink-0">
                                {item.exemptCategory}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between gap-1 text-[9px] opacity-80">
                              <span className="truncate">{item.reason}</span>
                              <span className="inline-flex items-center gap-0.5 font-bold shrink-0">
                                <Lock className="w-2.5 h-2.5" />
                                선택 불가
                              </span>
                            </div>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Pending FA Compensation Direct Pick Panel (사용자 구단 FA 이탈 시 상대 구단 보상 명단 직접 지명 · 3일 기한) */}
          {(career.pendingFaCompensationPicks ?? []).length > 0 && (
            <div className="space-y-3">
              {(career.pendingFaCompensationPicks ?? []).map((pickCase) => {
                const acqName = KBO_TEAMS[pickCase.acquiringTeamId].name;
                const acqShort = KBO_TEAMS[pickCase.acquiringTeamId].shortName;
                const candidates = pickCase.unprotectedCandidateIds
                  .map((id) => career.players[id])
                  .filter(
                    (p): p is NonNullable<typeof p> =>
                      Boolean(p && p.teamId === pickCase.acquiringTeamId)
                  )
                  .sort((a, b) => {
                    if (!fogOfWarScouting) {
                      return (
                        scoreCompensationCandidateForTeam(career, b, career.playerTeamId) -
                        scoreCompensationCandidateForTeam(career, a, career.playerTeamId)
                      );
                    }
                    const sa = getScoutedSortValues(career, a, true);
                    const sb = getScoutedSortValues(career, b, true);
                    return sb.ovr - sa.ovr || sb.pot - sa.pot || a.age - b.age;
                  });
                const aiEval = evaluateAiCompensationDecision(
                  career,
                  career.playerTeamId,
                  candidates,
                  pickCase.previousAnnualSalaryBillion,
                  pickCase.faGrade,
                  { fogOfWarScouting }
                );
                return (
                  <div
                    key={pickCase.id}
                    className="border border-indigo-500/70 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-md p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-indigo-800 dark:text-indigo-200">
                            FA {pickCase.faGrade}등급 보상선수 직접 지명 ({pickCase.signedPlayerName} → {acqShort} 이적)
                          </span>
                          <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold font-mono-stats">
                            선택 마감: {pickCase.pickDeadlineDate} (명단 수령 후 3일 이내)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {acqName}가 제출한 보호선수 {pickCase.protectionLimit}인(자동 제외 {pickCase.autoExemptCount}명 별도) 외 보상 대상{' '}
                          <strong>{candidates.length}명</strong> 중 1명을 직접 지명(+보상금{' '}
                          <strong className="font-mono-stats">{pickCase.cashWithPlayerBillion.toFixed(1)}억</strong>)하거나 금전 보상만(
                          <strong className="font-mono-stats">{pickCase.cashOnlyBillion.toFixed(1)}억</strong>) 선택하세요.
                        </p>
                        <div className="text-[11px] text-indigo-700 dark:text-indigo-300 font-semibold mt-1">
                          AI 추천 분석: {aiEval.reason}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const decision =
                                aiEval.mode === 'PLAYER' && aiEval.chosenPlayer
                                  ? ({ mode: 'PLAYER', playerId: aiEval.chosenPlayer.id } as const)
                                  : ({ mode: 'CASH_ONLY' } as const);
                              const res = resolveUserFaCompensationPick(career, pickCase.id, decision);
                              onUpdateCareer(res.nextCareer, res.backupSnapshot);
                              setNotice({ type: 'ok', text: res.summary });
                            } catch (err) {
                              setNotice({ type: 'err', text: err instanceof Error ? err.message : '보상 지명 오류' });
                            }
                          }}
                          className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          AI 추천 자동 선택
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const res = resolveUserFaCompensationPick(career, pickCase.id, {
                                mode: 'CASH_ONLY',
                              });
                              onUpdateCareer(res.nextCareer, res.backupSnapshot);
                              setNotice({ type: 'ok', text: res.summary });
                            } catch (err) {
                              setNotice({ type: 'err', text: err instanceof Error ? err.message : '금전 보상 오류' });
                            }
                          }}
                          className="px-3 py-1.5 rounded border border-emerald-600/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-600 hover:text-white text-xs font-bold cursor-pointer"
                        >
                          금전 보상만 선택 ({pickCase.cashOnlyBillion.toFixed(1)}억 · {pickCase.faGrade === 'A' ? '300%' : '200%'})
                        </button>
                      </div>
                    </div>

                    {candidates.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        보호명단 외 지명 가능한 선수가 없습니다. 우측 상단의 금전 보상만 선택 버튼을 눌러 정산하세요.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-72 overflow-y-auto overscroll-contain pr-1">
                        {candidates.map((cand) => {
                          const isTopPick = aiEval.bestCandidate?.id === cand.id;
                          return (
                            <div
                              key={cand.id}
                              className={`p-2.5 rounded border text-[11px] flex flex-col justify-between gap-2 ${
                                isTopPick
                                  ? 'border-indigo-500 bg-white dark:bg-slate-900 shadow-xs'
                                  : 'border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/80'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-bold truncate">
                                    {cand.name} ({formatCompactPlayerPosition(cand, 1)} · {cand.age}세)
                                  </span>
                                  <span className="flex items-center gap-1 shrink-0">
                                    {isTopPick && (
                                      <span className="px-1 py-px rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[9px] font-bold">
                                        AI 추천
                                      </span>
                                    )}
                                    <span className="font-mono-stats font-bold text-indigo-600 dark:text-indigo-400">
                                      {fmtScoutOvrPot(cand)}
                                    </span>
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 font-mono-stats mt-0.5 flex items-center justify-between gap-1">
                                  <span>연봉 {cand.contract.annualSalary.toFixed(1)}억 · {cand.rosterTier}</span>
                                  <span className="truncate">{formatFaPlayerSeasonStatsBrief(cand)}</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  try {
                                    const res = resolveUserFaCompensationPick(career, pickCase.id, {
                                      mode: 'PLAYER',
                                      playerId: cand.id,
                                    });
                                    onUpdateCareer(res.nextCareer, res.backupSnapshot);
                                    setNotice({ type: 'ok', text: res.summary });
                                  } catch (err) {
                                    setNotice({ type: 'err', text: err instanceof Error ? err.message : '보상선수 지명 오류' });
                                  }
                                }}
                                className="w-full py-1 rounded bg-slate-900 dark:bg-indigo-600 hover:opacity-90 text-white text-[11px] font-bold cursor-pointer"
                              >
                                보상선수 지명 (+{pickCase.cashWithPlayerBillion.toFixed(1)}억)
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Own Club Departed FA Players (자동 이탈 → 원소속 재계약 협상 · 보상 없음) */}
          {myDepartedFa.length > 0 && (
            <div className="border border-orange-500/60 bg-orange-50/50 dark:bg-orange-950/20 rounded-md p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-extrabold text-orange-800 dark:text-orange-300">
                    FA 자격 취득 · 구단 자동 이탈 선수 ({myDepartedFa.length}명)
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    FA가 되어 팀 로스터에서 자동으로 이탈했습니다. 원소속팀 잔류 재계약 시 보상선수·보상금이 면제되며, 미계약 시 차기 시즌 타 구단으로 이적합니다.
                  </p>
                </div>
              </div>
              <div className="max-h-[380px] overflow-y-auto overscroll-contain pr-1.5 divide-y divide-orange-200/70 dark:divide-orange-900/40">
                {myDepartedFa.map((item) => (
                  <FaMarketOfferRow
                    key={item.player.id}
                    mode="own"
                    career={career}
                    salaryCap={salaryCap}
                    item={item}
                    neg={faComp?.negotiations[item.player.id]}
                    isFranchiseStar={faFranchiseStarIds.has(item.player.id)}
                    onSelectPlayer={onSelectPlayer}
                    onUpdateCareer={onUpdateCareer}
                    onNotice={handleSetNotice}
                    onOpenPendingContract={handleOpenPendingContract}
                    onOpenLongTermNegotiation={handleOpenLongTermNegotiation}
                  />
                ))}
              </div>
            </div>
          )}

          {/* External FA Market (#6, #23, #25, #26, #33) */}
          {renderFaMarketPanel('official')}

          {/* Overseas Returnees (#10) */}
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold">해외 리그 복귀 선수 시장 (KBO 출신 원소속 복귀)</div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  • <strong>KBO 출신 해외파(김하승·이정휘·김혜승·송성민 등)</strong>: 국내 복귀 시 원소속 구단 단독 복귀권이 적용되어 타 구단 FA 이적이 불가합니다.
                  <br />• <strong>고교 졸업 후 해외 직행 선수(배지훈·박효진 등 · KBO 규약 제107조)</strong>: 해외 계약 종료 후 <strong>2년 유예기간</strong>을 거쳐 <strong>KBO 신인 드래프트</strong>로만 입단 가능(최소 {career.season + 2}시즌~)하며, 유예기간 동안 현역·사회복무요원 등으로 <strong>병역 의무 해결</strong>이 필요하므로 자유계약 영입이 불가합니다. (아마추어·해외파 &gt; 국내 복귀·제107조 탭에서 추적)
                </p>
              </div>
              <div className="flex items-center gap-2">
                {overseasReturnees.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = advanceOverseasReturneeMarketRound(career);
                      onUpdateCareer(res.nextCareer, res.backupSnapshot);
                      setNotice({
                        type: 'ok',
                        text:
                          res.signedSummaries.length > 0
                            ? `타 구단 해외 복귀 영입 체결: ${res.signedSummaries.join(' · ')}`
                            : '타 구단 해외 복귀 영입 검토를 마쳤습니다. (추가 계약 없음)',
                      });
                    }}
                    className="px-2.5 py-1 rounded border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/50 cursor-pointer"
                  >
                    타 구단 영입 경쟁 1라운드 진행
                  </button>
                )}
                <span className="text-[11px] font-mono-stats text-slate-500">
                  등록 {overseasReturnees.length}명
                </span>
              </div>
            </div>
            {overseasReturnees.length === 0 ? (
              <p className="text-slate-500">현재 복귀 협상 가능한 해외파 선수가 없습니다.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-[420px] overflow-y-auto overscroll-contain pr-1">
                {overseasReturnees.map((cand) => {
                  const terms = getOverseasReturneeContractTerms(cand, career.playerTeamId);
                  const { hasOriginalClub: hasExclusiveOrig, isOriginalClub: isOrig, years, finalTotal, signingBonus: bonus, annualSalary: annual } = terms;
                  const isFreeOverseasFa = cand.returnPath === '해외FA자유복귀';
                  const candPortrait = resolveLicensedPortraitByPermanentId(cand.permanentId, cand.playerName);
                  return (
                    <div key={cand.id} className="p-3 rounded border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2 font-bold">
                          <div className="flex items-center gap-2 min-w-0">
                            {candPortrait && (
                              <img
                                src={candPortrait.url}
                                alt={`${cand.playerName} 프로필`}
                                loading="lazy"
                                decoding="async"
                                className="w-10 h-11 rounded-md object-cover object-top bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            )}
                            <span className="truncate">{cand.playerName} ({cand.position} · {cand.age}세)</span>
                          </div>
                          <span className="font-mono-stats text-indigo-600 dark:text-indigo-400 shrink-0">
                            {fogOfWarScouting && !isOrig
                              ? `추정 OVR ~${Math.round(cand.ability / 5) * 5}±`
                              : `OVR ${cand.ability}`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {cand.overseasClub} ·{' '}
                          {isFreeOverseasFa ? (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              해외 FA 복귀 (전 구단 자유 계약{cand.originalKboTeamId ? ` · 전 ${KBO_TEAMS[cand.originalKboTeamId].shortName}` : ''})
                            </span>
                          ) : hasExclusiveOrig ? (
                            <span className="font-semibold text-amber-700 dark:text-amber-300">
                              포스팅 복귀 · 원소속 {KBO_TEAMS[cand.originalKboTeamId!].shortName} 단독
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              자유 복귀 가능
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{cand.overseasSummary}</p>
                      </div>
                      <button
                        type="button"
                        disabled={hasExclusiveOrig && !isOrig}
                        onClick={() => {
                          if (hasExclusiveOrig && !isOrig) return;
                          const preview = previewContractSalaryCapImpact(career, {
                            title: `${cand.playerName} 해외 복귀 계약 승인 (${years}년 총액 ${finalTotal}억 원)`,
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
                                setNotice({ type: 'ok', text: `${cand.playerName} 해외 복귀 영입 완료 (${years}년 ${finalTotal}억)` });
                              } catch (err) {
                                setNotice({ type: 'err', text: err instanceof Error ? err.message : '해외 복귀 영입 오류' });
                              }
                            },
                          });
                        }}
                        className={`w-full py-1.5 rounded font-bold ${
                          hasExclusiveOrig && !isOrig
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                            : 'bg-slate-900 dark:bg-indigo-600 text-white cursor-pointer'
                        }`}
                      >
                        {hasExclusiveOrig && !isOrig
                          ? `포스팅 원소속 ${KBO_TEAMS[cand.originalKboTeamId!].shortName} 단독 복귀권 (타구단 영입 불가)`
                          : `${years}년 ${finalTotal}억 영입 ${
                              isFreeOverseasFa
                                ? '(해외 FA 자유 계약)'
                                : !hasExclusiveOrig
                                  ? '(동등 조건)'
                                  : '(포스팅 원소속 12% 할인)'
                            }`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {signedOverseasReturnees.length > 0 && (
              <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  구단별 해외 복귀 영입 완료 ({signedOverseasReturnees.length}명)
                </div>
                <div className="flex flex-wrap gap-2">
                  {signedOverseasReturnees.map((cand) => {
                    const teamMeta = cand.signedTeamId ? KBO_TEAMS[cand.signedTeamId] : null;
                    const isMine = cand.signedTeamId === career.playerTeamId;
                    return (
                      <div
                        key={`signed-${cand.id}`}
                        className={`px-2.5 py-1 rounded border text-[11px] flex items-center gap-1.5 ${
                          isMine
                            ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span className="font-extrabold">
                          {teamMeta ? teamMeta.shortName : 'KBO 구단'}
                        </span>
                        <span className="text-slate-400">←</span>
                        <span className="font-bold">
                          {cand.playerName} ({cand.position})
                        </span>
                        <span className="font-mono-stats text-slate-500 dark:text-slate-400">
                          {cand.signedYears ?? cand.demandedYears}년 {cand.signedTotalBillion ?? cand.demandedTotalBillion}억
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* TAB 1: AI-Delegated One-Click Domestic Contracts with Budget Cap */}
      {subTab === 'contracts' && (
        <div className="space-y-4">
          {/* Non-FA Multi-Year & Franchise Star Long-Term Contract Panel (전체 국내 선수 대상) */}
          {(() => {
            const franchiseMap = new Map(
              getTeamFranchiseStars(career, career.playerTeamId)
                .filter((a) => career.players[a.playerId]?.category === '국내')
                .map((a) => [a.playerId, a])
            );
            const allClubDomesticActive = Object.values(career.players).filter(
              (p) =>
                p.teamId === career.playerTeamId &&
                p.category === '국내' &&
                (p.rosterTier === '1군' || p.rosterTier === '2군') &&
                !isMilitaryServing(p.militaryStatus)
            );
            const eligibleCandidates = allClubDomesticActive
              .filter((p) => isEligibleForNonFaMultiYearContract(career, p))
              .map((p) => {
                const star = franchiseMap.get(p.id) ?? evaluateFranchiseStar(career, p);
                return { player: p, star, isFranchise: star.tier !== '일반' };
              })
              .sort((a, b) => {
                if (a.isFranchise !== b.isFranchise) return a.isFranchise ? -1 : 1;
                if (a.isFranchise && b.isFranchise && b.star.score !== a.star.score) {
                  return b.star.score - a.star.score;
                }
                return (
                  b.player.ability - a.player.ability ||
                  b.player.potential - a.player.potential ||
                  a.player.name.localeCompare(b.player.name, 'ko')
                );
              });
            const lockedLongTermCount = allClubDomesticActive.length - eligibleCandidates.length;
            const franchiseEligibleCount = eligibleCandidates.filter((c) => c.isFranchise).length;
            const regularEligibleCount = eligibleCandidates.length - franchiseEligibleCount;
            if (eligibleCandidates.length === 0) return null;

            const scopedCandidates = eligibleCandidates.filter((c) => {
              if (nonFaScope === 'franchise') return c.isFranchise;
              if (nonFaScope === 'regular') return !c.isFranchise;
              return true;
            });
            const filteredCandidates = scopedCandidates.filter(({ player: pl, star, isFranchise }) =>
              matchesQuery(
                franchiseSearch,
                pl.name,
                pl.position,
                pl.rosterTier,
                pl.uniformNumber,
                isFranchise ? star.tier : '일반 비FA 다년',
                star.protectionTier
              )
            );
            return (
              <div className="border border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/15 rounded-md overflow-hidden text-xs flex flex-col">
                {/* 고정 상단 헤더: 제목 · 범위 필터 · 검색 */}
                <div className="p-4 border-b border-amber-200/80 dark:border-amber-900/50 bg-amber-50/90 dark:bg-amber-950/40 space-y-2.5 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-amber-800 dark:text-amber-300">
                        비FA 다년계약 · 프랜차이즈 장기 연장 (계약금 없음 · 연봉 + 옵션 · 전체 국내 선수 2~6년 · 핵심 유망주 최대 8년 · 만 35세+ 베테랑 1~2년)
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        KBO 규정에 따라 비FA 다년계약은 계약금 없이 보장 연봉 + 옵션(인센티브, 시즌 조건 달성 시 지급)으로 구성됩니다. 시즌 중이거나 당해 연봉 계약이 완료된 선수는 당해 연봉·경쟁균형세를 유지한 채 차기 시즌(FA 예정 해)부터 발효되며, 이미 잔여 2년 이상 다년계약·연장계약이 확정된 선수는 자동 제외됩니다.
                      </p>
                    </div>
                    <span className="font-mono-stats text-[11px] text-amber-800 dark:text-amber-200 font-bold px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30">
                      대상 {eligibleCandidates.length}명 · 표시 {filteredCandidates.length}명
                      {lockedLongTermCount > 0 ? ` (다년계약 보유 ${lockedLongTermCount}명 제외)` : ''}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex rounded border border-amber-400/50 bg-white dark:bg-slate-950 overflow-hidden text-[11px]">
                        {(
                          [
                            { id: 'all', label: `전체 (${eligibleCandidates.length})` },
                            { id: 'franchise', label: `프랜차이즈 (${franchiseEligibleCount})` },
                            { id: 'regular', label: `일반 선수 (${regularEligibleCount})` },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setNonFaScope(opt.id)}
                            className={`px-2.5 py-1 font-bold transition-colors ${
                              nonFaScope === opt.id
                                ? 'bg-amber-600 text-white'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-amber-500/10'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <div className="relative min-w-[200px] max-w-xs">
                        <Search className="w-3.5 h-3.5 text-amber-700/60 dark:text-amber-300/60 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={franchiseSearch}
                          onChange={(e) => setFranchiseSearch(e.target.value)}
                          placeholder="선수 이름 · 포지션 · 1군/2군 · 등급 검색"
                          className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded border border-amber-400/50 bg-white dark:bg-slate-950"
                        />
                      </div>
                    </div>
                    {filteredCandidates.length > 5 && (
                      <span className="text-[10px] text-amber-800/80 dark:text-amber-300/80 font-medium">
                        목록 영역에서 마우스 휠·스크롤바로 마지막 선수까지 확인할 수 있습니다.
                      </span>
                    )}
                  </div>
                </div>

                {/* 세로 스크롤 목록 영역 (전체 대상 선수 누락 없이 출력) */}
                {filteredCandidates.length === 0 ? (
                  <div className="p-6 text-center text-slate-500">
                    검색 조건에 해당하는 비FA 다년계약 대상 선수가 없습니다.
                  </div>
                ) : (
                  <div
                    data-testid="franchise-stars-scroll-list"
                    className="max-h-[420px] overflow-y-auto overscroll-contain px-4 divide-y divide-amber-200/70 dark:divide-amber-900/40"
                  >
                    {filteredCandidates.map(({ player: p, star, isFranchise }, idx) => {
                      const baseQuote = quoteNonFaMultiYearContract(career, p);
                      const yearRange = baseQuote.yearRange;
                      const rawSelectedYears = franYearsMap[p.id] ?? yearRange.defaultYears;
                      const years = Math.max(
                        yearRange.minYears,
                        Math.min(yearRange.maxYears, rawSelectedYears)
                      );
                      const quote = quoteNonFaMultiYearContract(career, p, years);
                      const yearOptions = Array.from(
                        { length: yearRange.maxYears - yearRange.minYears + 1 },
                        (_, i) => yearRange.minYears + i
                      );
                      const defaultAnnual = quote.suggestedAnnualBillion;
                      const defaultOption = quote.suggestedOptionBillion;
                      const annualVal = Number(franAnnualMap[p.id] ?? defaultAnnual);
                      const optionVal = Number(franBonusMap[p.id] ?? defaultOption);
                      const safeAnnual = Number.isFinite(annualVal) && annualVal > 0 ? annualVal : defaultAnnual;
                      const safeOption = Number.isFinite(optionVal) && optionVal >= 0 ? optionVal : defaultOption;
                      const annualOptionCap = safeOption > 0 ? Number((safeOption / years).toFixed(2)) : 0;
                      const estTotal = Number((safeAnnual * years + safeOption).toFixed(1));
                      const contractTiming = quote.timing;
                      const contractKindLabel = isFranchise
                        ? yearRange.isVeteranShortTerm
                          ? '베테랑 재계약'
                          : '장기계약'
                        : '비FA 다년계약';

                      return (
                        <div
                          key={p.id}
                          data-testid="franchise-star-row"
                          className="py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
                              <span className="font-mono-stats text-[10px] text-amber-700/70 dark:text-amber-300/70 font-bold w-5 shrink-0">
                                {idx + 1}.
                              </span>
                              <button
                                type="button"
                                onClick={() => onSelectPlayer?.(p.id)}
                                className="font-extrabold text-slate-900 dark:text-white hover:underline shrink-0 whitespace-nowrap"
                              >
                                {p.name}
                              </button>
                              {isFranchise ? (
                                <FranchiseStarIcon
                                  active={star.tier === '레전드' || star.tier === '핵심 프랜차이즈'}
                                  title={star.tier}
                                />
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-[10px] font-bold shrink-0">
                                  일반 · {p.rosterTier}
                                </span>
                              )}
                              <PlayerCompactTag career={career} player={p} />
                              <span className="font-mono-stats text-slate-500 shrink-0">
                                {p.position} · {p.age}세 · OVR {p.ability}/{p.potential} · {star.tenureSeasons}시즌
                              </span>
                              {yearRange.isVeteranShortTerm && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                                  베테랑 1~2년
                                </span>
                              )}
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 border ${
                                  contractTiming.isDeferredExtension
                                    ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
                                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                }`}
                                title={
                                  contractTiming.isDeferredExtension
                                    ? `당해 ${career.season}시즌 기존 연봉 유지 · ${contractTiming.startSeason}시즌부터 연장 발효`
                                    : `${contractTiming.startSeason}시즌부터 즉시 발효`
                                }
                              >
                                {contractTiming.startSeason}~{contractTiming.endSeason}
                                {contractTiming.isDeferredExtension ? ' 발효' : ' 즉시'}
                              </span>
                            </div>
                            <div className="pl-7 text-[11px] text-slate-500 font-mono-stats">
                              현재 계약:{' '}
                              {formatKrwContractSummary({
                                years: p.contract.years,
                                totalBillion: p.contract.totalValue,
                                annualSalaryBillion: p.contract.annualSalary,
                                signingBonusBillion: p.contract.signingBonus,
                                incentiveTotalBillion: p.contract.incentiveTotalBillion,
                                startSeason: p.contract.startSeason,
                              })}{' '}
                              · 희망 총액 약 {quote.minAcceptedTotalBillion.toFixed(1)}억+
                              {isFranchise ? ` (충성할인 · 기념상품 연 ${star.annualMerchBillion}억)` : ''}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <select
                              value={years}
                              onChange={(e) => {
                                const nextYears = Number(e.target.value);
                                setFranYearsMap((prev) => ({ ...prev, [p.id]: nextYears }));
                                const nextQ = quoteNonFaMultiYearContract(career, p, nextYears);
                                setFranAnnualMap((prev) => ({
                                  ...prev,
                                  [p.id]: String(nextQ.suggestedAnnualBillion),
                                }));
                                setFranBonusMap((prev) => ({
                                  ...prev,
                                  [p.id]: String(nextQ.suggestedOptionBillion),
                                }));
                              }}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                            >
                              {yearOptions.map((y) => (
                                <option key={y} value={y}>
                                  {y}년
                                </option>
                              ))}
                            </select>
                            <span className="text-slate-500">연봉</span>
                            <input
                              type="number"
                              step="0.1"
                              min="0.4"
                              max="40"
                              value={franAnnualMap[p.id] ?? String(defaultAnnual)}
                              onChange={(e) =>
                                setFranAnnualMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="w-16 px-1.5 py-1 text-right font-mono-stats rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                            <span
                              className="text-slate-500"
                              title="KBO 비FA 다년계약은 계약금이 없으며, 옵션(인센티브)은 시즌 조건 달성 시 연간 분할 지급됩니다."
                            >
                              옵션
                            </span>
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max="100"
                              title={`계약 기간 전체 옵션 총액 (연 최대 ${annualOptionCap}억 · 계약금 0억)`}
                              value={franBonusMap[p.id] ?? String(defaultOption)}
                              onChange={(e) =>
                                setFranBonusMap((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="w-16 px-1.5 py-1 text-right font-mono-stats rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                            />
                            <span
                              className="font-mono-stats font-bold text-slate-700 dark:text-slate-200"
                              title={
                                safeOption > 0
                                  ? `보장 연봉 ${(safeAnnual * years).toFixed(1)}억 + 옵션 ${safeOption.toFixed(1)}억(연 최대 ${annualOptionCap}억)`
                                  : `보장 연봉 ${(safeAnnual * years).toFixed(1)}억 (옵션 없음)`
                              }
                            >
                              총 {estTotal}억
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const preview = previewContractSalaryCapImpact(career, {
                                  title: isFranchise
                                    ? `${p.name}(${star.tier}) 프랜차이즈 ${contractKindLabel} (${contractTiming.startSeason}~${contractTiming.endSeason} · ${years}년 총 ${estTotal}억 · 옵션 ${safeOption}억)`
                                    : `${p.name} 비FA 다년계약 (${contractTiming.startSeason}~${contractTiming.endSeason} · ${years}년 총 ${estTotal}억 · 옵션 ${safeOption}억)`,
                                  items: [
                                    {
                                      existingPlayerId: p.id,
                                      playerName: p.name,
                                      category: '국내',
                                      years,
                                      annualSalaryBillion: safeAnnual,
                                      signingBonusBillion: 0,
                                      incentiveTotalBillion: safeOption,
                                      cashRequiredNowBillion: 0,
                                      startsNextSeason: contractTiming.isDeferredExtension,
                                      effectiveStartSeason: contractTiming.startSeason,
                                    },
                                  ],
                                });
                                setPendingContract({
                                  preview,
                                  confirmLabel: isFranchise
                                    ? `단장 승인 · 프랜차이즈 ${contractKindLabel} 체결`
                                    : `단장 승인 · 비FA 다년계약 (${contractTiming.startSeason}~${contractTiming.endSeason}) 체결`,
                                  execute: () => {
                                    try {
                                      setNotice(null);
                                      const res = proposeNonFaMultiYearContract(
                                        career,
                                        p.id,
                                        years,
                                        safeAnnual,
                                        safeOption
                                      );
                                      onUpdateCareer(res.nextCareer, res.backupSnapshot);
                                      setFranYearsMap((prev) => {
                                        const nextMap = { ...prev };
                                        delete nextMap[p.id];
                                        return nextMap;
                                      });
                                      setFranAnnualMap((prev) => {
                                        const nextMap = { ...prev };
                                        delete nextMap[p.id];
                                        return nextMap;
                                      });
                                      setFranBonusMap((prev) => {
                                        const nextMap = { ...prev };
                                        delete nextMap[p.id];
                                        return nextMap;
                                      });
                                      setNotice({ type: 'ok', text: res.message });
                                    } catch (err) {
                                      setNotice({
                                        type: 'err',
                                        text: err instanceof Error ? err.message : `${contractKindLabel} 제안 오류`,
                                      });
                                    }
                                  },
                                });
                              }}
                              className={`px-2.5 py-1 rounded text-white font-bold ${
                                isFranchise
                                  ? 'bg-amber-600 hover:bg-amber-700'
                                  : 'bg-sky-600 hover:bg-sky-700'
                              }`}
                            >
                              {isFranchise
                                ? yearRange.isVeteranShortTerm
                                  ? '재계약 제안'
                                  : '장기계약 제안'
                                : '비FA 다년 제안'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setLongTermTargetId(p.id)}
                              className="px-2 py-1 rounded border border-indigo-500/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 font-bold"
                              title="연도별 연봉 구조 · 구단/선수/상호옵션 · 바이아웃 · 성과 인센티브 3단계 상세 협상"
                            >
                              옵션·상세 협상
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {(() => {
            const filteredDomestic = visibleDomestic.filter((p) =>
              matchesQuery(domesticSearch, p.name, p.position, p.rosterTier, p.uniformNumber, p.contract.status)
            );
            return (
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden text-xs">
                <button
                  type="button"
                  onClick={() => setDomesticFilter('pending')}
                  className={`px-3 py-1 font-semibold ${
                    domesticFilter === 'pending'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : ''
                  }`}
                >
                  미계약·만료 ({pendingDomestic.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDomesticFilter('all')}
                  className={`px-3 py-1 font-semibold ${
                    domesticFilter === 'all'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : ''
                  }`}
                >
                  국내 전체 ({myDomestic.length})
                </button>
              </div>
              <div className="relative min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={domesticSearch}
                  onChange={(e) => setDomesticSearch(e.target.value)}
                  placeholder="국내 선수 이름·포지션 검색"
                  className="w-full pl-8 pr-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <span className="text-[11px] font-mono-stats text-slate-500">
                표시 {filteredDomestic.length}명 / 등록 {visibleDomestic.length}명
              </span>
            </div>

            <button
              type="button"
              disabled={pendingDomestic.length === 0}
              onClick={handleAutoSignAllPending}
              className="px-3 py-1.5 rounded team-accent-btn disabled:opacity-40 text-xs font-bold flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isWinterOffseason ? '미타결 단년 연봉 일괄 재계약' : '보유자금 한도 내 일괄 체결'}
              </span>
            </button>
          </div>

          {visibleDomestic.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded">
              {isWinterOffseason
                ? `${targetSeasonForDomestic}시즌 연봉 재계약이 필요한 국내 선수가 없습니다. 다년 연장 계약은 상단 [프랜차이즈 · 비FA 장기계약]에서 진행할 수 있습니다.`
                : '현재 미계약·만료 상태인 국내 선수가 없습니다. 상단에서 [국내 전체]를 선택해 계약 현황을 확인할 수 있습니다.'}
            </div>
          ) : filteredDomestic.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded">
              검색 조건에 해당하는 국내 선수가 없습니다.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto overscroll-contain border border-slate-200 dark:border-slate-800 rounded">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/95 sticky top-0 z-10 text-slate-500 shadow-xs">
                  <tr>
                    <th className="py-2 px-3">선수</th>
                    <th className="py-2 px-2">소속/포지션</th>
                    <th className="py-2 px-2 text-right">능력/잠재</th>
                    <th className="py-2 px-2">현재 상태</th>
                    <th className="py-2 px-2">
                      {isWinterOffseason ? '단년 연봉 재계약 조건' : '산정 계약 조건'}
                    </th>
                    <th className="py-2 px-2 text-right">총액</th>
                    <th className="py-2 px-3 text-right">
                      {isWinterOffseason ? '연봉 재계약' : '계약 체결'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDomestic.map((p) => {
                    const quote = isWinterOffseason
                      ? quoteWinterDomesticSalaryRenewal(career, p)
                      : generateAiDomesticContract(p);
                    const exceedsCash =
                      !isWinterOffseason &&
                      cashBalance !== null &&
                      quote.signingBonusBillion > cashBalance;
                    const contractYrs = Math.max(1, p.contract.years ?? 1);
                    const effEndSeason = getEffEndSeason(p);
                    const hasPendingExt = Boolean(p.contract.pendingExtension);
                    const isLockedMultiYear =
                      (p.contract.status === '확정' || hasPendingExt) &&
                      (contractYrs >= 2 || typeof p.signedAsFaSeason === 'number' || hasPendingExt) &&
                      effEndSeason >= targetSeasonForDomestic;
                    const isAlreadyConfirmedForTarget =
                      !isLockedMultiYear &&
                      p.contract.status === '확정' &&
                      effEndSeason >= targetSeasonForDomestic;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 font-semibold whitespace-nowrap">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            {p.uniformNumber !== undefined && (
                              <span className="font-mono-stats text-[10px] font-bold text-slate-400">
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
                            <span className="text-[11px] font-normal text-slate-400">{p.age}세</span>
                            <PlayerCompactTag career={career} player={p} />
                          </div>
                        </td>
                        <td className="py-2 px-2 text-slate-500">
                          {p.rosterTier} · {p.position}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-stats font-semibold">
                          {p.ability}/{p.potential}
                        </td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[11px] font-semibold ${
                                p.contract.status === '확정'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {p.contract.status} ({p.contract.yearsRemaining}년)
                            </span>
                            <PlayerFaCountdownBadge career={career} player={p} />
                          </div>
                          <div className="text-[10px] font-mono-stats text-slate-400 mt-0.5">
                            계약 {p.contract.startSeason ?? career.season}~
                            {p.contract.endSeason ??
                              (p.contract.startSeason ?? career.season) +
                                Math.max(0, p.contract.years - 1)}
                            시즌
                          </div>
                          {p.contract.pendingExtension && (
                            <div className="text-[10px] font-mono-stats text-indigo-600 dark:text-indigo-400 font-semibold mt-0.5">
                              연장 확정: {p.contract.pendingExtension.startSeason}~
                              {p.contract.pendingExtension.endSeason} ({p.contract.pendingExtension.years}년{' '}
                              {p.contract.pendingExtension.totalValue}억)
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2">
                          <div className="font-mono-stats font-bold text-slate-900 dark:text-white">
                            {quote.years}년 총액 {formatKrwBillionKorean(quote.totalBillion)}
                            <span className="font-normal text-[11px] text-slate-500 ml-1">
                              ({getFaMarketCycleSeason(career)}~{getFaMarketCycleSeason(career) + quote.years - 1})
                            </span>
                          </div>
                          <div className="text-[10px] font-mono-stats text-slate-500">
                            연 {formatKrwBillionKorean(quote.annualSalaryBillion).replace(' 원', '')}
                            {quote.signingBonusBillion > 0
                              ? ` + 계약금 ${formatKrwBillionKorean(quote.signingBonusBillion).replace(' 원', '')}`
                              : ''}
                            {' · '}
                            {quote.rationale}
                            {quote.optionType && quote.optionType !== '없음'
                              ? ` · ${quote.optionType}(+${quote.optionYearSalary}억)`
                              : ''}
                            {quote.incentiveTarget
                              ? ` · 인센티브(${quote.incentiveTarget} +${quote.incentiveBonusBillion}억)`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono-stats font-bold">
                          <span className={exceedsCash ? 'text-red-600 dark:text-red-400' : 'text-orange-600 dark:text-orange-400'}>
                            {quote.years}년 {formatKrwBillionKorean(quote.totalBillion)}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {p.contract.optionType && p.contract.optionType !== '없음' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleExerciseOption(p.id, true)}
                                  className="px-2 py-1 rounded text-[11px] font-bold border border-emerald-500/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white whitespace-nowrap"
                                  title={`${p.contract.optionType} (+1년 ${p.contract.optionYearSalary ?? 0}억) 실행`}
                                >
                                  옵션실행
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleExerciseOption(p.id, false)}
                                  className="px-2 py-1 rounded text-[11px] font-semibold border border-rose-400/60 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white whitespace-nowrap"
                                  title={`${p.contract.optionType} 미실행${(p.contract.optionBuyoutBillion ?? 0) > 0 ? ` (바이아웃 ${p.contract.optionBuyoutBillion}억 지급)` : ''}`}
                                >
                                  미실행{(p.contract.optionBuyoutBillion ?? 0) > 0 ? `(${p.contract.optionBuyoutBillion}억)` : ''}
                                </button>
                              </>
                            )}
                            {isLockedMultiYear ? (
                              <span
                                className="px-2.5 py-1 rounded text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap"
                                title={`${effEndSeason}시즌까지 확정된 FA·다년 계약 진행 중 (연봉 협상 대상 외)`}
                              >
                                FA·다년 계약중 (~{effEndSeason})
                              </span>
                            ) : isAlreadyConfirmedForTarget ? (
                              <span
                                className="px-2.5 py-1 rounded text-[11px] font-bold bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 whitespace-nowrap"
                                title={`${targetSeasonForDomestic}시즌 단년 연봉 계약이 이미 확정되었습니다 (중복 계약 불가)`}
                              >
                                {isWinterOffseason
                                  ? `${targetSeasonForDomestic} 재계약 완료`
                                  : `${targetSeasonForDomestic} 단년 확정`}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={exceedsCash}
                                onClick={() => handleOneClickDomesticSign(p.id)}
                                className={`px-3 py-1 rounded text-xs font-bold whitespace-nowrap ${
                                  exceedsCash
                                    ? 'border border-red-400/50 text-red-500 opacity-70 cursor-not-allowed'
                                    : isWinterOffseason
                                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                    : 'bg-orange-600 hover:bg-orange-700 text-white'
                                }`}
                              >
                                {exceedsCash
                                  ? '자금 부족'
                                  : isWinterOffseason
                                  ? '연봉 재계약'
                                  : '계약 체결'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          </div>
            );
          })()}
        </div>
      )}

      {/* TAB 2: Foreign 3+1 (Virtual & Real Scout Market + Termination + Budget Cap) */}
      {subTab === 'foreign' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold">
                보유 외국인 · 아시아쿼터 ({myForeignLimits.maxRegular}+{asiaQuotaLimit})
              </div>
              <span className="text-xs font-mono-stats font-bold text-indigo-600 dark:text-indigo-400">
                외인 {foreignSlots.regularCount}/{myForeignLimits.maxRegular} · 아쿼 {foreignSlots.asianCount}/{asiaQuotaLimit}
              </span>
            </div>

            {(() => {
              const repKey = `${career.season}-${career.playerTeamId}`;
              const repUsed = career.foreignReplacementsUsedByTeam?.[repKey] ?? { regular: 0, injury: 0, asiaRegular: 0 };
              const isInSeasonNow = career.phase === 'REGULAR_SEASON' || career.phase === 'POSTSEASON';
              return (
                <div className="px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] space-y-0.5">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-slate-600 dark:text-slate-300">
                      {career.season}시즌 교체 횟수 {isInSeasonNow ? '(계약 해지 포함)' : '(오프시즌 제한 없음)'}
                    </span>
                    <span className="font-mono-stats font-bold text-orange-600 dark:text-amber-400">
                      일반 {repUsed.regular}/2회 · 부상대체 {repUsed.injury}회
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    6주(42일) 이상 장기 부상 외인은 교체 횟수 차감 없이 단기 대체 외인 영입 가능
                  </div>
                </div>
              );
            })()}

            {foreignSlots.tempForeignPlayers.length > 0 && (
              <div className="p-2.5 rounded border border-amber-400/60 bg-amber-50/70 dark:bg-amber-950/25 space-y-2 text-xs">
                <div className="font-bold text-amber-800 dark:text-amber-300">
                  6주 부상 대체 외국인 운용 중 ({foreignSlots.tempForeignPlayers.length}명)
                </div>
                {foreignSlots.tempForeignPlayers.map((tp) => {
                  const meta = tp.tempForeignReplacement!;
                  const orig = career.players[meta.originalPlayerId];
                  const gamesElapsed = Math.max(0, career.gamesPlayed - meta.startRound);
                  const remainMinGames = Math.max(0, meta.minReturnRound - career.gamesPlayed);
                  const origRecovered = !orig?.injury || orig.injury.daysRemaining <= 0;
                  const canReturnNow = origRecovered && remainMinGames === 0;
                  return (
                    <div key={tp.id} className="p-2 rounded bg-white/80 dark:bg-slate-900/80 border border-amber-300/50 space-y-1.5">
                      <div className="flex items-center justify-between gap-1 font-bold">
                        <span>{tp.name} (임시 대체)</span>
                        <span className="font-mono-stats text-[10px] text-amber-700 dark:text-amber-300">
                          {gamesElapsed}/36경기 경과
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        원소속 재활: <strong>{meta.originalPlayerName}</strong> ·{' '}
                        {!origRecovered
                          ? `재활 중 (잔여 ${orig?.injury?.daysRemaining ?? 0}일)`
                          : remainMinGames > 0
                          ? `완치 · 6주 의무 경과 잔여 ${remainMinGames}경기`
                          : '완치 · 6주 경과 (복귀 가능)'}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={!canReturnNow}
                          onClick={() => handleResolveTempForeign(tp.id, 'return_original')}
                          className={`flex-1 py-1 px-2 rounded text-[11px] font-bold ${
                            canReturnNow
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                              : 'border border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {remainMinGames > 0 && origRecovered
                            ? `원소속 복귀 (${remainMinGames}G 남음)`
                            : '원소속 복귀 (0회 차감)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveTempForeign(tp.id, 'promote_temp')}
                          className="flex-1 py-1 px-2 rounded bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold cursor-pointer"
                        >
                          정식 전환 (1회 차감)
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 text-xs">
              {[...foreignSlots.regularPlayers, ...foreignSlots.asianPlayers].length === 0 ? (
                <div className="p-3 rounded border border-dashed border-slate-300 dark:border-slate-700 text-slate-500">
                  현재 등록된 외국인·아시아쿼터 선수가 없습니다. 우측 마켓에서 영입하세요.
                </div>
              ) : (
                [...foreignSlots.regularPlayers, ...foreignSlots.asianPlayers].map((fp) => {
                  const quote = quoteForeignPlayerRenewal(career, fp);
                  const ev = quote.evaluation;
                  const totalUsdLabel = `$${(quote.suggestedTotalUsd / 1_000_000).toFixed(2)}M`;
                  return (
                  <div
                    key={fp.id}
                    className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onSelectPlayer?.(fp.id)}
                            className="truncate hover:text-orange-600 dark:hover:text-orange-400 hover:underline text-left"
                          >
                            {fp.name}
                          </button>
                          <PlayerCategoryTag category={fp.category} compact />
                          {fp.nationality && (
                            <NationalityBadge
                              nationality={getNationalityDisplay(fp.nationality).label}
                              size="xs"
                              className="text-[10px] font-semibold text-slate-500"
                            />
                          )}
                          {quote.alreadyRenewedForTarget ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              {quote.targetSeason} 계약 확정
                            </span>
                          ) : ev.tier === 'MLB자동진출' ? (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                              {fp.category === '아시아쿼터' ? 'JPB·APB 진출권' : 'APB·JPB 진출권'}
                            </span>
                          ) : ev.tier === '마이너계약유력' ? (
                            <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[10px] font-bold">
                              {fp.category === '아시아쿼터' ? 'JPB·APB 오퍼 유력' : 'JPB·APB 진출 유력'}
                            </span>
                          ) : ev.mlbLikelihood === '유력' ? (
                            <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                              APB·JPB 주목
                            </span>
                          ) : ev.tier === '부진_교체검토' ? (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                              부진 · 해지/유지 선택
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                              {ev.tier === '재계약추천' ? '재계약 추천' : '계약 평가중'}
                            </span>
                          )}
                        </div>
                        {fp.previousLeagueClub && (
                          <div className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 mt-0.5 truncate">
                            직전 소속: {sanitizeOverseasDisplayText(fp.previousLeagueClub)}
                          </div>
                        )}
                        <div className="text-slate-500 font-mono-stats mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>
                            {fp.position} · {fp.age}세
                          </span>
                          {(() => {
                            const fpHand = resolveCandidateHandedness({
                              permanentId: fp.permanentId,
                              name: fp.name,
                              birthYear: fp.birthYear,
                              role: fp.role,
                              position: fp.position,
                              throws: fp.throws,
                              bats: fp.bats,
                            });
                            return (
                              <span
                                className={`font-sans px-1.5 py-0.25 rounded border text-[10px] font-bold ${getHandednessBadgeClass(fpHand)}`}
                              >
                                {fpHand.label}
                              </span>
                            );
                          })()}
                          <span>
                            · 능력 {fp.ability}/{fp.potential} · {fp.contract.startSeason ?? career.season}~
                            {fp.contract.endSeason ?? career.season}시즌
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-300 mt-0.5">
                          시즌 평가: <span className="font-mono-stats font-semibold">{ev.statSummary}</span>
                        </div>
                        <div className="mt-1.5 space-y-0.5">
                          <div className="flex justify-between text-[10px] text-slate-500 font-mono-stats">
                            <span>KBO 리그 적응도</span>
                            <span className="font-bold text-slate-700 dark:text-slate-200">
                              {fp.kboAdaptation ?? 80}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                            <div
                              className="h-full bg-indigo-500"
                              style={{ width: `${Math.min(100, fp.kboAdaptation ?? 80)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!fp.tempForeignReplacement && (
                        <button
                          type="button"
                          disabled={quote.alreadyRenewedForTarget}
                          onClick={() => handleRenewForeign(fp.id)}
                          title={
                            quote.alreadyRenewedForTarget
                              ? `${quote.targetSeason}시즌 계약 유지 완료`
                              : `${quote.targetSeason}시즌 계약 유지 (${quote.adjustmentLabel} · 계약금 ${quote.upfrontKrwBillion}억)`
                          }
                          className={`flex-1 min-w-[110px] py-1 px-2 rounded text-[11px] font-bold ${
                            quote.alreadyRenewedForTarget
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 cursor-default'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                          }`}
                        >
                          {quote.alreadyRenewedForTarget
                            ? `${quote.targetSeason} 계약 유지 완료`
                            : `계약 유지 (${totalUsdLabel})`}
                        </button>
                      )}
                      {fp.category === '외국인' &&
                        !fp.tempForeignReplacement &&
                        (career.phase === 'REGULAR_SEASON' || career.phase === 'POSTSEASON') &&
                        fp.injury &&
                        fp.injury.daysRemaining >= 42 && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplaceId('');
                              setTempInjuryReplaceId(tempInjuryReplaceId === fp.id ? '' : fp.id);
                            }}
                            className={`px-2 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                              tempInjuryReplaceId === fp.id
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-emerald-500 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                            }`}
                          >
                            {tempInjuryReplaceId === fp.id ? '6주 대체 대상 선택됨' : '6주 부상 대체 영입'}
                          </button>
                        )}
                      {!fp.tempForeignReplacement && (
                        <button
                          type="button"
                          onClick={() => {
                            setTempInjuryReplaceId('');
                            setReplaceId(replaceId === fp.id ? '' : fp.id);
                          }}
                          className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                            replaceId === fp.id
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {replaceId === fp.id ? '교체 대상' : '교체 지정'}
                        </button>
                      )}
                      {!fp.tempForeignReplacement && (
                        <button
                          type="button"
                          onClick={() => handleReleaseForeign(fp.id)}
                          className="px-2 py-1 rounded border border-red-500/50 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserMinus className="w-3 h-3" />
                          <span>계약 해지</span>
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })
              )}
            </div>

            {(() => {
              const foreignMlbExports = (career.mlbExports ?? []).filter(
                (ex) =>
                  (ex.exportRoute === '외국인역수출' || ex.exportRoute === '아시아쿼터역수출') &&
                  !isPastForeignExport(ex, career.season)
              );
              if (foreignMlbExports.length === 0) return null;
              return (
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px]">
                  <div className="font-bold text-indigo-700 dark:text-indigo-300">
                    KPB → APB · JPB 역수출 (외국인 · 아시아쿼터 {foreignMlbExports.length}명)
                  </div>
                  <div className="space-y-1">
                    {foreignMlbExports.slice(0, 8).map((ex) => {
                      const isNpb = ex.targetLeague === 'NPB' || ex.contractTier === 'NPB계약';
                      const isMinor = !isNpb && (ex.contractTier === '마이너계약' || ex.status === '마이너 AAA');
                      const isAsianRoute = ex.exportRoute === '아시아쿼터역수출';
                      return (
                        <div
                          key={ex.id}
                          className={`px-2 py-1 rounded border flex items-center justify-between gap-1 ${
                            isNpb
                              ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60'
                              : isMinor
                              ? 'bg-violet-50/70 dark:bg-violet-950/30 border-violet-200/70 dark:border-violet-800/60'
                              : 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/70 dark:border-indigo-800/60'
                          }`}
                        >
                          <span className="font-bold truncate flex items-center gap-1">
                            {isAsianRoute && (
                              <span className="px-1 py-px rounded bg-teal-600/15 text-teal-700 dark:text-teal-300 text-[9px] font-black shrink-0">
                                아쿼
                              </span>
                            )}
                            <span className="truncate">
                              {ex.playerName} ({KBO_TEAMS[ex.fromKboTeamId]?.shortName ?? ex.fromKboTeamId})
                            </span>
                          </span>
                          <span
                            className={`font-mono-stats shrink-0 ${
                              isNpb
                                ? 'text-amber-700 dark:text-amber-300'
                                : isMinor
                                ? 'text-violet-700 dark:text-violet-300'
                                : 'text-indigo-700 dark:text-indigo-300'
                            }`}
                          >
                            {isNpb
                              ? `→ ${formatOverseasClubName(ex.mlbTeam)} (JPB ${ex.contractYears}년 $${ex.guaranteedUsdMillions}M)`
                              : isMinor
                              ? `→ ${formatOverseasClubName(ex.mlbTeam)} (마이너 초청 · 승격 시 $${ex.guaranteedUsdMillions}M)`
                              : `→ ${formatOverseasClubName(ex.mlbTeam)} (APB ${ex.contractYears}년 $${ex.guaranteedUsdMillions}M)`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          {(() => {
            const filteredForeignMarket = visibleForeignMarket.filter((c) => {
              const hand = resolveForeignCandidateHandedness(c);
              if (foreignHandFilter !== '전체') {
                if (foreignHandFilter === '우투' && hand.throws !== 'R') return false;
                if (foreignHandFilter === '좌투' && hand.throws !== 'L') return false;
                if (foreignHandFilter === '우타' && hand.bats !== 'R') return false;
                if (foreignHandFilter === '좌타' && hand.bats !== 'L') return false;
                if (foreignHandFilter === '양타' && hand.bats !== 'S') return false;
              }
              return matchesQuery(
                foreignSearch,
                c.name,
                c.position,
                c.nationality,
                c.category,
                c.previousLeagueClub,
                hand.label
              );
            });
            return (
          <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-sm font-bold">해외 외국인 · 가상 스카우트 마켓</div>
                <div className="flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px]">
                  {(['전체', '외국인', '아시아쿼터'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setForeignMarketFilter(f)}
                      className={`px-2 py-0.5 font-semibold ${
                        foreignMarketFilter === f
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : ''
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] font-mono-stats text-slate-500">
                  표시 {filteredForeignMarket.length} / 등록 {visibleForeignMarket.length}명
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[170px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={foreignSearch}
                    onChange={(e) => setForeignSearch(e.target.value)}
                    placeholder="이름·포지션·국적·투타 검색"
                    className="w-full pl-8 pr-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <select
                  value={foreignHandFilter}
                  onChange={(e) =>
                    setForeignHandFilter(e.target.value as '전체' | '우투' | '좌투' | '우타' | '좌타' | '양타')
                  }
                  aria-label="외국인 후보 투타 필터"
                  className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <option value="전체">투타 전체</option>
                  <option value="우투">우투</option>
                  <option value="좌투">좌투</option>
                  <option value="우타">우타</option>
                  <option value="좌타">좌타</option>
                  <option value="양타">양타</option>
                </select>
                {(() => {
                  const refreshStat = getForeignMarketRefreshStatus(career);
                  return (
                    <button
                      type="button"
                      disabled={refreshStat.remaining <= 0}
                      onClick={handleRefreshMarket}
                      title={`현재 난이도 시즌당 최대 ${refreshStat.max}회 갱신 가능`}
                      className={`px-2.5 py-1 rounded border text-xs font-semibold inline-flex items-center gap-1.5 ${
                        refreshStat.remaining <= 0
                          ? 'border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                          : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                      }`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>가상 마켓 갱신</span>
                      <span className="font-mono-stats text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        {refreshStat.remaining}/{refreshStat.max}
                      </span>
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Overseas Scout Dispatch Bar */}
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">해외 스카우트 파견 (특급 외국인·아시아쿼터 직접 발굴)</span>
                <span className="text-[11px] text-slate-500 font-mono-stats">
                  파견 이력 {(career.scoutMissions ?? []).length}회
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {(
                  [
                    { region: '미국 AAA', label: '미국 AAA', cost: '4억' },
                    { region: '일본 NPB 2군', label: '일본 JPB 2군', cost: '3억' },
                    { region: '중남미 윈터리그', label: '중남미 윈터리그', cost: '3.5억' },
                    { region: '대만 CPBL', label: '대만 CPBL', cost: '2.5억' },
                    { region: '호주 ABL', label: '호주 ABL', cost: '2.5억' },
                    { region: '멕시코 LMB', label: '멕시코리그', cost: '3.5억' },
                    { region: '베네수엘라 LVBP', label: '베네수엘라 윈터리그', cost: '3.5억' },
                    { region: '쿠바 CNS', label: '쿠바리그', cost: '3.5억' },
                    { region: '미국 독립리그', label: '미국 독립리그', cost: '2억' },
                    { region: '일본 독립리그', label: '일본 독립리그', cost: '1.5억' },
                  ] as { region: ScoutDispatchMission['region']; label: string; cost: string }[]
                ).map((item) => (
                  <button
                    key={item.region}
                    type="button"
                    onClick={() => handleDispatchScout(item.region)}
                    className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-orange-500 text-left"
                  >
                    <div className="font-bold text-[11px]">{item.label}</div>
                    <div className="text-[10px] font-mono-stats text-orange-600 dark:text-orange-400">
                      파견비 {item.cost}
                    </div>
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-slate-500">
                정규시즌 중에는 파견 6경기 뒤, 그 외 기간에는 바로 후보가 마켓 맨 위에 등록됩니다.
              </div>
              {(career.scoutMissions ?? [])
                .filter((m) => m.status === '진행중')
                .map((m) => (
                  <div
                    key={m.id}
                    className="px-2 py-1 rounded border border-amber-500/40 bg-amber-500/10 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
                  >
                    {m.region.replace('NPB', 'JPB')} 파견 중 · {Math.max(1, m.completedRound - career.gamesPlayed)}경기 뒤 후보 도착
                  </div>
                ))}
            </div>

            {recommendedForeign && (
              <div className="p-2.5 rounded border border-orange-500/30 bg-orange-50/40 dark:bg-orange-950/15 text-xs flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                <span>
                  <strong>스카우트 추천:</strong> {recommendedForeign.reason}
                </span>
              </div>
            )}

            {replaceId && (
              <div className="p-2 rounded border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-300 font-semibold">
                영입 체결 시 기존 [{career.players[replaceId]?.name}] 선수가 자동 해지(교체)되고 신규 선수가 등록됩니다.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs max-h-[560px] overflow-y-auto overscroll-contain pr-1">
              {filteredForeignMarket.map((c) => {
                const krwCost = usdToKrwBillion(c.suggestedTotalUsd);
                const bonusKrw = usdToKrwBillion(c.suggestedSigningBonusUsd);
                const exceedsCash = cashBalance !== null && bonusKrw > cashBalance;
                const isAiPick = recommendedForeign?.candidateId === c.id;
                const replaceMatchesCategory = Boolean(
                  replaceId && career.players[replaceId]?.category === c.category
                );
                const slotFull =
                  !replaceMatchesCategory &&
                  ((c.category === '외국인' && foreignSlots.regularCount >= myForeignLimits.maxRegular) ||
                    (c.category === '아시아쿼터' && foreignSlots.asianCount >= asiaQuotaLimit));

                return (
                  <div
                    key={c.id}
                    className={`p-3.5 rounded border flex flex-col justify-between gap-2.5 ${
                      isAiPick
                        ? 'border-orange-500/80 bg-orange-50/30 dark:bg-orange-950/15'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start gap-2.5">
                        <div className="w-12 h-[60px] shrink-0 rounded-lg border border-slate-200/80 dark:border-slate-700/70 bg-transparent overflow-hidden select-none">
                          <img
                            src={
                              c.portraitUrl && !isVirtualForeignPortraitUrl(c.portraitUrl)
                                ? resolvePublicAssetUrl(c.portraitUrl)
                                : renderPlayerSilhouetteDataUrl('FA')
                            }
                            alt={`${c.name} 프로필`}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.dataset.fallbackApplied === '1') return;
                              img.dataset.fallbackApplied = '1';
                              img.src = renderPlayerSilhouetteDataUrl('FA');
                            }}
                            className="w-full h-full object-contain object-bottom"
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="font-bold text-sm truncate">{c.name}</span>
                              <PlayerCategoryTag category={c.category} compact />
                              <NationalityBadge
                                nationality={getNationalityDisplay(c.nationality).label}
                                size="xs"
                                className="text-[10px] font-semibold text-slate-500"
                              />
                            </div>
                            <span className="font-mono-stats font-bold text-orange-600 dark:text-orange-400 shrink-0">
                              {fogOfWarScouting
                                ? `${formatFoggedRatingRange(`${career.careerId}:fpool:${c.id}:ovr`, c.ability, 4)}/${formatFoggedRatingRange(`${career.careerId}:fpool:${c.id}:pot`, c.potential, 5)}`
                                : `${c.ability}/${c.potential}`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-500">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>
                                {c.position} · {c.age}세
                              </span>
                              {(() => {
                                const hand = resolveForeignCandidateHandedness(c);
                                return (
                                  <span
                                    className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getHandednessBadgeClass(hand)}`}
                                  >
                                    {hand.label}
                                  </span>
                                );
                              })()}
                            </div>
                            <div className="flex items-center gap-1">
                              {c.isVirtual && (
                                <span className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-semibold">
                                  가상 영입풀
                                </span>
                              )}
                              {(career.scoutMissions ?? []).some((m) => m.discoveredCandidate?.id === c.id) && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                  직접 발굴
                                </span>
                              )}
                              {isAiPick && (
                                <span className="px-1.5 py-0.5 rounded bg-orange-600 text-white text-[10px] font-bold">
                                  추천
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      {c.previousLeagueClub && (
                        <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/25 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                          <Globe2 className="w-3 h-3 shrink-0" />
                          <span>직전: {sanitizeOverseasDisplayText(c.previousLeagueClub)}</span>
                        </div>
                      )}
                      <div className="font-mono-stats font-bold text-slate-900 dark:text-slate-100">
                        1년 총액{' '}
                        <span className={exceedsCash ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>
                          {formatKrwBillionKorean(krwCost)}
                        </span>{' '}
                        <span className="text-[11px] font-normal text-slate-500">
                          (${c.suggestedTotalUsd.toLocaleString()} ·{' '}
                          {career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
                            ? career.season + 1
                            : career.season}
                          시즌)
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug">{c.scoutingNote}</div>
                      <ForeignLastSeasonStats candidate={c} season={getForeignLastSeasonYear(career)} />
                    </div>

                    {tempInjuryReplaceId && c.category === '외국인' ? (
                      (() => {
                        const sixWeekUsd = Math.max(
                          50_000,
                          Math.min(150_000, Math.round((c.suggestedTotalUsd * 0.15) / 10_000) * 10_000)
                        );
                        const sixWeekKrw = usdToKrwBillion(sixWeekUsd);
                        const tempExceedsCash = cashBalance !== null && sixWeekKrw > cashBalance;
                        return (
                          <button
                            type="button"
                            disabled={tempExceedsCash}
                            onClick={() => handleSignTempInjuryForeign(c, tempInjuryReplaceId)}
                            className={`w-full py-1.5 rounded font-bold ${
                              tempExceedsCash
                                ? 'border border-red-400/50 text-red-500 opacity-70 cursor-not-allowed'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                            }`}
                          >
                            {tempExceedsCash
                              ? `보유 자금 부족 (6주 필요 ${sixWeekKrw.toFixed(2)}억)`
                              : `6주 부상 대체 단기 영입 ($${(sixWeekUsd / 1000).toFixed(0)}k · 0회 차감)`}
                          </button>
                        );
                      })()
                    ) : (
                      <button
                        type="button"
                        disabled={exceedsCash || slotFull}
                        onClick={() => handleSignForeign(c)}
                        className={`w-full py-1.5 rounded font-bold ${
                          exceedsCash
                            ? 'border border-red-400/50 text-red-500 opacity-70 cursor-not-allowed'
                            : slotFull
                            ? 'border border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                            : 'bg-orange-600 hover:bg-orange-700 text-white'
                        }`}
                      >
                        {exceedsCash
                          ? `계약금 자금 부족 (필요 ${bonusKrw.toFixed(1)}억)`
                          : slotFull
                          ? '슬롯 만석 (동일 카테고리 해지/교체 지정 필요)'
                          : replaceMatchesCategory
                          ? '교체 계약 체결'
                          : '계약 체결'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
            );
          })()}
        </div>
      )}

      {/* TAB 3: Incoming Rival Trade Offers + 3-Step Trade with Market Value Index & KBO Trade Window */}
      {subTab === 'trade' && (
        <div className="space-y-4">
          {/* KBO 트레이드 시장 개방/폐쇄 및 마감 카운트다운 상태 배너 */}
          <div
            className={`rounded-md border p-3.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
              isTradeClosed
                ? 'border-rose-500/50 bg-rose-50/75 dark:bg-rose-950/30'
                : tradeWindow.isDeadlineWeek
                ? 'border-amber-500/60 bg-amber-50/75 dark:bg-amber-950/30'
                : 'border-emerald-500/45 bg-emerald-50/60 dark:bg-emerald-950/20'
            }`}
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {isTradeClosed ? (
                  <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-extrabold ${
                    isTradeClosed
                      ? 'bg-rose-600 text-white'
                      : tradeWindow.daysUntilDeadline === 0
                      ? 'bg-rose-600 text-white'
                      : tradeWindow.isDeadlineWeek
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-emerald-600 text-white'
                  }`}
                >
                  {isTradeClosed
                    ? '트레이드 시장 폐쇄'
                    : tradeWindow.daysUntilDeadline === 0
                    ? '트레이드 마감 당일 (D-Day)'
                    : '트레이드 시장 개방'}
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {tradeWindow.statusLabel}
                </span>
                {tradeWindow.isOpen && tradeWindow.daysUntilDeadline !== null && (
                  <span className="font-mono-stats font-extrabold text-amber-700 dark:text-amber-300">
                    {tradeWindow.daysUntilDeadline === 0
                      ? '마감까지 D-Day (오늘 23:59)'
                      : `마감(${tradeWindow.deadlineIsoDate})까지 D-${tradeWindow.daysUntilDeadline}일`}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {tradeWindow.detailText}
              </p>
            </div>
            <div className="text-right font-mono-stats text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
              <div>현재 일자: {tradeWindow.currentIsoDate}</div>
              <div>
                트레이드 가능: KS 종료 다음 날 ~ {tradeWindow.deadlineIsoDate}
              </div>
            </div>
          </div>

          {/* 우리 구단 트레이드 블록 (매물 공개 & 경쟁 오퍼 모집) */}
          {(() => {
            const blockIds = (career.tradeBlock?.playerIds ?? []).filter(
              (id) => career.players[id]?.teamId === career.playerTeamId
            );
            const eligibleBlockIds = blockIds.filter((id) => {
              const pl = career.players[id];
              return Boolean(pl && getTradeBlockIneligibilityReason(career, pl) === null);
            });
            const blockPref = career.tradeBlock?.preference ?? '유망주 패키지';
            const blockMode = career.tradeBlock?.mode ?? '개별 매물';
            const isPackageMode = blockMode === '다대일 패키지';
            const packageEligibleCount = Math.min(eligibleBlockIds.length, MAX_TRADE_BLOCK_PACKAGE_PLAYERS);
            const packageEligibleSet = new Set(eligibleBlockIds.slice(0, MAX_TRADE_BLOCK_PACKAGE_PLAYERS));
            const canSolicitBlock = isPackageMode
              ? eligibleBlockIds.length >= 2
              : eligibleBlockIds.length >= 1;
            const myBlockCandidates = Object.values(career.players)
              .filter(
                (p) =>
                  p.teamId === career.playerTeamId &&
                  p.category === '국내' &&
                  (p.rosterTier === '1군' || p.rosterTier === '2군') &&
                  !p.injury &&
                  !isMilitaryServing(p.militaryStatus)
              )
              .sort((a, b) => {
                const aBlocked = getTradeBlockIneligibilityReason(career, a) ? 1 : 0;
                const bBlocked = getTradeBlockIneligibilityReason(career, b) ? 1 : 0;
                return aBlocked - bBlocked || b.ability - a.ability || b.potential - a.potential;
              });

            return (
              <div className="border border-amber-500/40 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold flex items-center gap-2 flex-wrap">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      <span>트레이드 블록 (매물 공개 · {blockIds.length}/{MAX_TRADE_BLOCK_PLAYERS}명)</span>
                      {isPackageMode && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[10px] font-extrabold">
                          다대일 패키지 ({packageEligibleCount >= 2 ? `${packageEligibleCount}:1` : '2~4명 필요'})
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isPackageMode
                        ? `등록한 트레이드 가능 선수 2~${MAX_TRADE_BLOCK_PACKAGE_PLAYERS}명을 한 묶음 패키지로 묶어, 타 구단의 핵심 선수 1명을 영입하는 다대일(2:1~4:1) 경쟁 오퍼를 즉시 수신함으로 받아볼 수 있습니다.`
                        : '트레이드 가능한 선수를 매물로 공개하고 원하는 대가를 지정하면, 관심 있는 AI 구단 2~4곳의 경쟁 오퍼를 즉시 수신함으로 받아볼 수 있습니다. (프랜차이즈 스타 등 트레이드 불가 선수는 자동 제외)'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex rounded border border-amber-400/50 bg-slate-50 dark:bg-slate-950 overflow-hidden text-[11px]">
                      {TRADE_BLOCK_MODES.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onUpdateCareer(setTradeBlockMode(career, m))}
                          className={`px-2.5 py-1.5 font-bold transition-colors cursor-pointer ${
                            blockMode === m
                              ? 'bg-amber-600 text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-amber-500/10'
                          }`}
                        >
                          {m === '다대일 패키지' ? '다대일 패키지 (N:1)' : '개별 매물'}
                        </button>
                      ))}
                    </div>
                    <select
                      value={blockPref}
                      onChange={(e) => {
                        onUpdateCareer(
                          setTradeBlockPreference(
                            career,
                            e.target.value as (typeof TRADE_BLOCK_PREFERENCES)[number]
                          )
                        );
                      }}
                      className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
                    >
                      {TRADE_BLOCK_PREFERENCES.map((pref) => (
                        <option key={pref} value={pref}>
                          희망 대가: {pref}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isTradeClosed || !canSolicitBlock}
                      title={
                        isPackageMode && eligibleBlockIds.length < 2
                          ? '다대일 패키지 오퍼를 모집하려면 최소 2명의 트레이드 가능 선수를 등록하세요.'
                          : undefined
                      }
                      onClick={() => {
                        try {
                          setNotice(null);
                          const res = solicitTradeBlockCompetingOffers(career, blockMode);
                          onUpdateCareer(res.nextCareer, res.backupSnapshot);
                          setNotice({
                            type: 'ok',
                            text: isPackageMode
                              ? `다대일 패키지(${packageEligibleCount}:1) 매물에 대해 타 구단 '${blockPref}' 조건 오퍼 ${res.newOffers.length}건이 수신함에 도착했습니다. (이전 블록 오퍼는 만료 처리)`
                              : `트레이드 블록 매물에 '${blockPref}' 조건 오퍼 ${res.newOffers.length}건이 수신함에 도착했습니다. (이전 블록 오퍼는 만료 처리)`,
                          });
                        } catch (err) {
                          setNotice({
                            type: 'err',
                            text: err instanceof Error ? err.message : '경쟁 오퍼 모집 오류',
                          });
                        }
                      }}
                      className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white font-extrabold whitespace-nowrap cursor-pointer"
                    >
                      {isPackageMode
                        ? `다대일 패키지 오퍼 모집 (${packageEligibleCount >= 2 ? `${packageEligibleCount}:1` : `${eligibleBlockIds.length}/2명`})`
                        : `경쟁 오퍼 모집 (${eligibleBlockIds.length}명)`}
                    </button>
                  </div>
                </div>

                {/* Selected Block Players */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {blockIds.length === 0 ? (
                    <span className="text-[11px] text-slate-400">
                      {isPackageMode
                        ? `아래 드롭다운에서 다대일 패키지로 묶을 선수 2~${MAX_TRADE_BLOCK_PACKAGE_PLAYERS}명을 추가하세요.`
                        : '아래 드롭다운에서 매물로 공개할 선수를 추가하세요.'}
                    </span>
                  ) : (
                    blockIds.map((pid) => {
                      const pl = career.players[pid];
                      if (!pl) return null;
                      const blockedReason = getTradeBlockIneligibilityReason(career, pl);
                      const inActivePackage = isPackageMode && !blockedReason && packageEligibleSet.has(pid);
                      const isPackageOverflow = isPackageMode && !blockedReason && !packageEligibleSet.has(pid);
                      return (
                        <span
                          key={pid}
                          title={
                            blockedReason ??
                            (isPackageOverflow
                              ? `다대일 패키지는 앞 ${MAX_TRADE_BLOCK_PACKAGE_PLAYERS}명까지 묶어 제시됩니다.`
                              : undefined)
                          }
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded border font-bold text-[11px] ${
                            blockedReason
                              ? 'border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : inActivePackage
                              ? 'border-indigo-500/40 bg-indigo-500/10 text-indigo-800 dark:text-indigo-200'
                              : 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          <span>
                            {pl.name} ({pl.position} · {pl.ability}/{pl.potential})
                          </span>
                          {blockedReason && (
                            <span className="text-[10px] font-extrabold text-rose-600 dark:text-rose-400">
                              [트레이드 불가]
                            </span>
                          )}
                          {inActivePackage && (
                            <span className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-300">
                              [패키지]
                            </span>
                          )}
                          {isPackageOverflow && (
                            <span className="text-[10px] font-semibold text-slate-500">
                              [예비]
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                const { nextCareer } = togglePlayerOnTradeBlock(career, pid);
                                onUpdateCareer(nextCareer);
                              } catch (err) {
                                setNotice({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : '매물 제외 오류',
                                });
                              }
                            }}
                            className="text-rose-600 dark:text-rose-400 hover:underline font-extrabold cursor-pointer"
                            title="트레이드 블록에서 제외"
                          >
                            ×
                          </button>
                        </span>
                      );
                    })
                  )}
                  {blockIds.length < MAX_TRADE_BLOCK_PLAYERS && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        try {
                          const { nextCareer } = togglePlayerOnTradeBlock(career, e.target.value);
                          onUpdateCareer(nextCareer);
                        } catch (err) {
                          setNotice({
                            type: 'err',
                            text: err instanceof Error ? err.message : '매물 등록 오류',
                          });
                        }
                      }}
                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-semibold"
                    >
                      <option value="">+ 매물 선수 등록...</option>
                      {myBlockCandidates
                        .filter((p) => !blockIds.includes(p.id))
                        .map((p) => {
                          const blockedReason = getTradeBlockIneligibilityReason(career, p);
                          return (
                            <option key={p.id} value={p.id} disabled={Boolean(blockedReason)}>
                              [{p.rosterTier}] {p.name} ({p.position} · {p.age}세 · {p.ability}/{p.potential})
                              {blockedReason ? ' — 트레이드 불가' : ''}
                            </option>
                          );
                        })}
                    </select>
                  )}
                </div>
              </div>
            );
          })()}

          <DraftPickHoldingsBoard career={career} />

          {/* 타 구단 트레이드 제안 수신함 */}
          <div className="border border-indigo-500/40 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>타 구단 트레이드 제안 수신함 ({pendingIncomingTrades.length}건)</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  다른 9개 KBO 구단 단장실이 트레이드 가능 기간(한국시리즈 종료 다음 날 ~ 7월 31일)에 공식 트레이드 요청서를 보냅니다.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
              <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                받고 싶은 포지션
                <select
                  data-testid="trade-wanted-position"
                  value={wantedTradePos}
                  onChange={(e) => setWantedTradePos(e.target.value as WantedTradePosition | '')}
                  className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                >
                  <option value="">상관없음</option>
                  {(Object.keys(WANTED_TRADE_POSITION_LABEL) as WantedTradePosition[]).map((k) => (
                    <option key={k} value={k}>
                      {WANTED_TRADE_POSITION_LABEL[k]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={isTradeClosed}
                onClick={() => {
                  try {
                    setNotice(null);
                    const res = solicitIncomingTradeOffers(career, wantedTradePos || null);
                    onUpdateCareer(res.nextCareer, res.backupSnapshot);
                    setNotice({
                      type: 'ok',
                      text: `타 구단 단장실로부터 ${wantedTradePos ? `${WANTED_TRADE_POSITION_LABEL[wantedTradePos]} 포함 ` : ''}신규 트레이드 제안 ${res.newOffers.length}건이 도착했습니다.`,
                    });
                  } catch (err) {
                    setNotice({ type: 'err', text: err instanceof Error ? err.message : '제안 요청 오류' });
                  }
                }}
                className="px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-bold whitespace-nowrap"
              >
                타 구단 트레이드 제안 받기
              </button>
              </div>
            </div>

            {pendingIncomingTrades.length === 0 ? (
              <div className="p-4 rounded border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500">
                현재 도착한 타 구단 트레이드 제안이 없습니다. 경기 진행 중 자동으로 도착하거나, 우측 버튼으로 타 구단 문의를 받을 수 있습니다.
              </div>
            ) : (
              <div className="space-y-3 max-h-[460px] overflow-y-auto overscroll-contain pr-1">
                {pendingIncomingTrades.map((offer) => {
                  const offerPlayers = offer.offerPlayerIds
                    .map((id) => career.players[id])
                    .filter(Boolean);
                  const reqPlayers = offer.requestPlayerIds
                    .map((id) => career.players[id])
                    .filter(Boolean);
                  const offerPickPoints =
                    offer.offerDraftPickRound === 1
                      ? 48
                      : offer.offerDraftPickRound === 2
                      ? 28
                      : offer.offerDraftPickRound === 3
                      ? 16
                      : 0;
                  const offerScore =
                    offerPlayers.reduce((s, p) => s + computePlayerTradeValue(p).index, 0) +
                    Math.round(offer.offerCashBillion * 4.5) +
                    offerPickPoints;
                  const reqScore = reqPlayers.reduce((s, p) => s + computePlayerTradeValue(p).index, 0);
                  const hasFoggedOfferPlayer =
                    fogOfWarScouting &&
                    offerPlayers.some((p) => getScoutedRatingDisplay(career, p, true).isFogged);

                  return (
                    <div
                      key={offer.id}
                      className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <TeamLogo teamId={offer.fromTeamId} size="sm" />
                          <div>
                            <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                              <span>{KBO_TEAMS[offer.fromTeamId].name} 트레이드 요청</span>
                              {reqPlayers.length >= 2 && offerPlayers.length === 1 && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 text-[10px] font-extrabold">
                                  다대일 {reqPlayers.length}:1
                                </span>
                              )}
                              <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                                {offer.aiStance}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              수신일 {offer.createdDate} · 마감 {offer.expiresRound}G · 가치 지수{' '}
                              {hasFoggedOfferPlayer ? '미정찰' : offerScore} vs {reqScore}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isTradeClosed}
                            onClick={() => {
                              try {
                                setNotice(null);
                                const res = acceptIncomingTradeOffer(career, offer.id);
                                onUpdateCareer(res.nextCareer, res.backupSnapshot);
                                setNotice({ type: 'ok', text: res.summary });
                              } catch (err) {
                                setNotice({ type: 'err', text: err instanceof Error ? err.message : '트레이드 수락 오류' });
                              }
                            }}
                            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold whitespace-nowrap"
                          >
                            제안 수락
                          </button>
                          <button
                            type="button"
                            disabled={isTradeClosed}
                            onClick={() => {
                              setTargetTeam(offer.fromTeamId);
                              setGiveIds([...offer.requestPlayerIds]);
                              setReceiveIds([...offer.offerPlayerIds]);
                              setCashInclude(0);
                              setReceiveCashInclude(Number((offer.offerCashBillion ?? 0).toFixed(1)));
                              setGiveDraftPicks([]);
                              if (offer.offerDraftPickRound) {
                                const theirOwned = getTeamOwnedUpcomingDraftPicks(
                                  career,
                                  offer.fromTeamId,
                                  TRADEABLE_DRAFT_PICK_MAX_ROUND
                                );
                                const matched = resolveOwnedPickForRound(
                                  theirOwned,
                                  offer.fromTeamId,
                                  offer.offerDraftPickRound
                                );
                                setReceiveDraftPicks(matched ? [matched] : []);
                              } else {
                                setReceiveDraftPicks([]);
                              }
                              setTradeEval(null);
                              setNotice({
                                type: 'ok',
                                text: `${KBO_TEAMS[offer.fromTeamId].shortName} 제안(현금·지명권 조건 포함)을 아래 트레이드 협상 테이블에 불러왔습니다. 조건을 조정해 역제안하세요.`,
                              });
                            }}
                            className="px-3 py-1.5 rounded border border-indigo-500/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 disabled:opacity-40 font-bold whitespace-nowrap"
                          >
                            조건 수정·역제안
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                const res = rejectIncomingTradeOffer(career, offer.id);
                                onUpdateCareer(res.nextCareer, res.backupSnapshot);
                                setNotice({
                                  type: 'ok',
                                  text: `${KBO_TEAMS[offer.fromTeamId].shortName}의 트레이드 제안을 거절했습니다.`,
                                });
                              } catch (err) {
                                setNotice({ type: 'err', text: err instanceof Error ? err.message : '거절 처리 오류' });
                              }
                            }}
                            className="px-2.5 py-1.5 rounded border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold whitespace-nowrap"
                          >
                            거절
                          </button>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-600 dark:text-slate-300">{offer.reason}</p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div className="p-2.5 rounded border border-emerald-500/30 bg-white dark:bg-slate-900 space-y-1">
                          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                            우리 구단이 받는 카드 ({KBO_TEAMS[offer.fromTeamId].shortName} 제시)
                          </div>
                          {offerPlayers.map((p) => (
                            <div key={p.id} className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectPlayer?.(p.id)}
                                className="font-bold hover:underline text-left"
                              >
                                {p.name}{' '}
                                <span className="font-normal text-slate-500">
                                  ({p.position} · {p.age}세 · {p.rosterTier})
                                </span>
                              </button>
                              <span className="font-mono-stats text-slate-700 dark:text-slate-300">
                                {fmtScoutOvrPot(p)}{' '}
                                {getScoutedRatingDisplay(career, p, fogOfWarScouting).isFogged
                                  ? ''
                                  : `(지수 ${computePlayerTradeValue(p).index})`}
                              </span>
                            </div>
                          ))}
                          {offer.offerCashBillion > 0 && (
                            <div className="text-[11px] font-mono-stats font-bold text-emerald-700 dark:text-emerald-400">
                              + 추가 현금 +{offer.offerCashBillion.toFixed(1)}억 원 수취
                            </div>
                          )}
                          {offer.offerDraftPickRound && (
                            <div className="text-[11px] font-mono-stats font-bold text-indigo-700 dark:text-indigo-300">
                              + 차기 신인 드래프트 {offer.offerDraftPickRound}라운드 지명권 포함
                            </div>
                          )}
                        </div>

                        <div className="p-2.5 rounded border border-orange-500/30 bg-white dark:bg-slate-900 space-y-1">
                          <div className="text-[11px] font-bold text-orange-700 dark:text-orange-400">
                            우리 구단이 보내는 카드 ({KBO_TEAMS[career.playerTeamId].shortName} 요구 대상)
                          </div>
                          {reqPlayers.map((p) => (
                            <div key={p.id} className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectPlayer?.(p.id)}
                                className="font-bold hover:underline text-left"
                              >
                                {p.name}{' '}
                                <span className="font-normal text-slate-500">
                                  ({p.position} · {p.age}세 · {p.rosterTier})
                                </span>
                              </button>
                              <span className="font-mono-stats text-slate-700 dark:text-slate-300">
                                {fmtScoutOvrPot(p)}{' '}
                                {getScoutedRatingDisplay(career, p, fogOfWarScouting).isFogged
                                  ? ''
                                  : `(지수 ${computePlayerTradeValue(p).index})`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold">1~3단계 직접 트레이드 협상 (시장가치 지수 · KBO 승인 심사)</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {isTradeClosed
                  ? `트레이드 금지 기간(8월 1일 ~ 한국시리즈 종료일)으로 사용자·AI 구단 모두 트레이드 제안 및 체결이 불가합니다.`
                  : `트레이드 마감일: ${tradeWindow.deadlineIsoDate}${
                      tradeWindow.daysUntilDeadline !== null
                        ? ` (D-${tradeWindow.daysUntilDeadline === 0 ? 'Day' : tradeWindow.daysUntilDeadline})`
                        : ''
                    } · FA 당해 연도/군복무/국대/외국인은 심사 제외`}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500">상대 구단:</span>
              <TeamLogo teamId={targetTeam} size="xs" />
              <select
                value={targetTeam}
                onChange={(e) => {
                  setTargetTeam(e.target.value as TeamId);
                  setReceiveIds([]);
                  setReceiveCashInclude(0);
                  setReceiveDraftPicks([]);
                  setTradeEval(null);
                }}
                className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                {otherTeams.map((t) => (
                  <option key={t} value={t}>
                    {KBO_TEAMS[t].name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(() => {
            const filteredMyDomesticTrade = myDomestic.filter((p) =>
              matchesQuery(tradeGiveSearch, p.name, p.position, p.rosterTier, p.uniformNumber)
            );
            const filteredTargetDomesticTrade = targetDomestic.filter((p) =>
              matchesQuery(tradeReceiveSearch, p.name, p.position, p.rosterTier, p.uniformNumber)
            );
            return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden flex flex-col">
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">보내는 선수 ({career.playerTeamId} 국내)</span>
                  <span className="font-mono-stats text-[11px] text-slate-500">
                    표시 {filteredMyDomesticTrade.length} / 등록 {myDomestic.length}명
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tradeGiveSearch}
                    onChange={(e) => setTradeGiveSearch(e.target.value)}
                    placeholder="보내는 선수 이름·포지션 검색"
                    className="w-full pl-8 pr-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="max-h-80 overflow-y-auto overscroll-contain px-3 py-1 divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMyDomesticTrade.map((p) => {
                  const checked = giveIds.includes(p.id);
                  const tv = computePlayerTradeValue(p);
                  return (
                    <label
                      key={p.id}
                      className={`py-1.5 px-1 flex flex-col gap-0.5 ${
                        Boolean(p.userTradeBlocked) || !evaluateLegendTradeAvailability(career, p, { ownerInitiated: true }).available
                          ? 'opacity-75 cursor-not-allowed bg-rose-500/5'
                          : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {(() => {
                        const legendGate = evaluateLegendTradeAvailability(career, p, { ownerInitiated: true });
                        const isUserLocked = Boolean(p.userTradeBlocked);
                        const locked = isUserLocked || (legendGate.isLegend && !legendGate.available);
                        return (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1 min-w-0 whitespace-nowrap">
                                <input
                                  type="checkbox"
                                  checked={checked && !locked}
                                  disabled={locked}
                                  onChange={() => {
                                    if (locked) return;
                                    setTradeEval(null);
                                    setGiveIds((prev) =>
                                      checked ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                                    );
                                  }}
                                />
                                <PlayerPortrait
                                  player={p}
                                  season={career.season}
                                  size="xs"
                                  showTeamBadge={false}
                                  showSourceTag={false}
                                />
                                {p.uniformNumber !== undefined && (
                                  <span className="font-mono-stats text-[10px] font-bold text-slate-400 shrink-0">
                                    #{p.uniformNumber}
                                  </span>
                                )}
                                <span className="font-semibold shrink-0">{p.name}</span>
                                <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                                <PlayerCompactTag career={career} player={p} />
                                <PlayerFaCountdownBadge career={career} player={p} compact />
                                <span className="text-[11px] text-slate-400 truncate">
                                  {p.rosterTier}·{p.position}·{p.age}세
                                </span>
                              </span>
                              <span className="font-mono-stats text-right shrink-0 whitespace-nowrap flex items-center gap-1.5">
                                <span>{p.ability}/{p.potential}</span>
                                <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                                  가치 {tv.index}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    try {
                                      const { nextCareer, blocked, prunedOffersCount } =
                                        togglePlayerTradeBlocked(career, p.id);
                                      if (blocked) {
                                        setGiveIds((prev) => prev.filter((x) => x !== p.id));
                                        setTradeEval(null);
                                      }
                                      onUpdateCareer(nextCareer);
                                      setNotice({
                                        type: 'ok',
                                        text: blocked
                                          ? `${p.name} 선수를 트레이드 불가로 설정했습니다.${
                                              prunedOffersCount > 0
                                                ? ` (관련 타 구단 제안 ${prunedOffersCount}건 자동 만료)`
                                                : ''
                                            }`
                                          : `${p.name} 선수의 트레이드 불가 설정을 해제했습니다.`,
                                      });
                                    } catch (err) {
                                      setNotice({
                                        type: 'err',
                                        text:
                                          err instanceof Error ? err.message : '트레이드 불가 설정 오류',
                                      });
                                    }
                                  }}
                                  title={
                                    isUserLocked
                                      ? '트레이드 불가 설정 해제'
                                      : '트레이드 불가 설정 (타 구단 트레이드 제안 차단)'
                                  }
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold border inline-flex items-center gap-0.5 cursor-pointer ${
                                    isUserLocked
                                      ? 'bg-amber-600 border-amber-600 text-white'
                                      : 'border-slate-300 dark:border-slate-700 text-slate-500 hover:border-amber-400 hover:text-amber-600 dark:hover:text-amber-400'
                                  }`}
                                >
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>{isUserLocked ? '트불✓' : '트불'}</span>
                                </button>
                              </span>
                            </div>
                            {locked && (
                              <div className="pl-5 text-[10px] text-rose-600 dark:text-rose-400 font-medium">
                                거래 불가:{' '}
                                {isUserLocked
                                  ? '단장 지정 트레이드 불가 (타 구단 AI 제안 차단됨)'
                                  : legendGate.reason}
                              </div>
                            )}
                            {!locked && legendGate.isLegend && checked && (
                              <div className="pl-5 text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                                주의: {legendGate.reason}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden flex flex-col">
              <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">받는 선수 ({targetTeam} 국내)</span>
                  <span className="font-mono-stats text-[11px] text-slate-500">
                    표시 {filteredTargetDomesticTrade.length} / 등록 {targetDomestic.length}명
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={tradeReceiveSearch}
                    onChange={(e) => setTradeReceiveSearch(e.target.value)}
                    placeholder="받는 선수 이름·포지션 검색"
                    className="w-full pl-8 pr-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="max-h-80 overflow-y-auto overscroll-contain px-3 py-1 divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTargetDomesticTrade.map((p) => {
                  const checked = receiveIds.includes(p.id);
                  const tv = computePlayerTradeValue(p);
                  const legendGate = evaluateLegendTradeAvailability(career, p);
                  const locked = legendGate.isLegend && !legendGate.available;
                  return (
                    <label
                      key={p.id}
                      className={`py-1.5 px-1 flex flex-col gap-0.5 ${
                        locked
                          ? 'opacity-65 cursor-not-allowed bg-rose-500/5'
                          : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 min-w-0 whitespace-nowrap">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => {
                              if (locked) return;
                              setTradeEval(null);
                              setReceiveIds((prev) =>
                                checked ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                              );
                            }}
                          />
                          <PlayerPortrait
                            player={p}
                            season={career.season}
                            size="xs"
                            showTeamBadge={false}
                            showSourceTag={false}
                          />
                          {p.uniformNumber !== undefined && (
                            <span className="font-mono-stats text-[10px] font-bold text-slate-400 shrink-0">
                              #{p.uniformNumber}
                            </span>
                          )}
                          <span className="font-semibold shrink-0">{p.name}</span>
                          <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                          <PlayerCompactTag career={career} player={p} />
                          <span className="text-[11px] text-slate-400 truncate">
                            {p.rosterTier}·{p.position}·{p.age}세
                          </span>
                        </span>
                        <span className="font-mono-stats text-right shrink-0 whitespace-nowrap">
                          <span>{fmtScoutOvrPot(p)}</span>
                          {!getScoutedRatingDisplay(career, p, fogOfWarScouting).isFogged && (
                            <span className="ml-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                              가치 {tv.index}
                            </span>
                          )}
                        </span>
                      </div>
                      {locked && (
                        <div className="pl-5 text-[10px] text-rose-600 dark:text-rose-400 font-medium">
                          거래 불가: {legendGate.reason}
                        </div>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
            );
          })()}

          {(() => {
            const myShort = KBO_TEAMS[career.playerTeamId].shortName;
            const targetShort = KBO_TEAMS[targetTeam].shortName;
            const setGiveCashClean = (val: number) => {
              const clamped = Math.min(10, Math.max(0, Number(val.toFixed(1))));
              setTradeEval(null);
              setCashInclude(clamped);
              if (clamped > 0) setReceiveCashInclude(0);
            };
            const setReceiveCashClean = (val: number) => {
              const clamped = Math.min(10, Math.max(0, Number(val.toFixed(1))));
              setTradeEval(null);
              setReceiveCashInclude(clamped);
              if (clamped > 0) setCashInclude(0);
            };
            return (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* 좌측: 우리 구단 → 상대 구단 보내는 현금 & 지명권 */}
                  <div className="p-3 rounded border border-orange-500/35 bg-orange-50/40 dark:bg-orange-950/15 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-orange-800 dark:text-orange-300">
                        우리 구단({myShort}) → {targetShort} 보내는 자산
                      </span>
                      <span className="text-[10px] font-mono-stats text-slate-500">
                        {myShort} 지급 · 양도
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          보내는 현금 ({myShort} 지급, 최대 10억):
                        </span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step={0.5}
                            value={cashInclude}
                            onChange={(e) => setGiveCashClean(Number(e.target.value) || 0)}
                            className="w-20 px-2 py-1 rounded border border-orange-300 dark:border-orange-800 bg-white dark:bg-slate-950 font-mono-stats text-right font-bold"
                          />
                          <span className="text-slate-500">억</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {[-1, -0.5, 0.5, 1].map((delta) => (
                          <button
                            key={`give-${delta}`}
                            type="button"
                            onClick={() => setGiveCashClean(cashInclude + delta)}
                            className="px-2 py-0.5 rounded border border-orange-300/80 dark:border-orange-800/80 bg-white dark:bg-slate-900 hover:bg-orange-100/70 dark:hover:bg-orange-950/50 font-mono-stats text-[11px] font-semibold cursor-pointer"
                          >
                            {delta > 0 ? `+${delta}억` : `${delta}억`}
                          </button>
                        ))}
                        {cashInclude > 0 && (
                          <button
                            type="button"
                            onClick={() => setGiveCashClean(0)}
                            className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-[11px] cursor-pointer"
                          >
                            초기화
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1.5 pt-1.5 border-t border-orange-200/70 dark:border-orange-900/40">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {myShort} 보유 지명권 양도 (다중 · 타팀 양수 포함):
                        </span>
                        <div className="flex items-center gap-1.5">
                          {giveDraftPicks.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setGiveDraftPicks([]);
                                setTradeEval(null);
                              }}
                              className="text-[10px] px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            >
                              초기화 ({giveDraftPicks.length})
                            </button>
                          )}
                        </div>
                      </div>
                      {myOwnedDraftPicks.length === 0 ? (
                        <div className="text-[11px] text-slate-400">보유 중인 거래 가능 지명권(1~5R)이 없습니다.</div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {myOwnedDraftPicks.map((pk) => {
                            const selected = giveDraftPicks.some(
                              (x) => x.round === pk.round && x.originalTeamId === pk.originalTeamId
                            );
                            const isAcquired = pk.originalTeamId !== career.playerTeamId;
                            const projSlot = projectedDraftSlotForTeam(career, pk.originalTeamId);
                            return (
                              <button
                                key={`give-pk-${pk.round}-${pk.originalTeamId}`}
                                type="button"
                                onClick={() => {
                                  setTradeEval(null);
                                  setGiveDraftPicks((prev) => toggleDraftPickAsset(prev, pk));
                                }}
                                className={`px-2 py-1 rounded-md border text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                                  selected
                                    ? 'bg-orange-600 border-orange-600 text-white shadow-xs'
                                    : isAcquired
                                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                                    : 'bg-white dark:bg-slate-900 border-orange-300/80 dark:border-orange-800/80 text-slate-700 dark:text-slate-200 hover:bg-orange-100/60 dark:hover:bg-orange-950/40'
                                }`}
                                title={`${KBO_TEAMS[pk.originalTeamId].name} 원소속 ${pk.round}라운드 (예상 라운드 내 ${projSlot}순위)`}
                              >
                                <span>
                                  {isAcquired
                                    ? `${KBO_TEAMS[pk.originalTeamId].shortName} ${pk.round}R`
                                    : `${pk.round}R`}
                                </span>
                                {isAcquired && (
                                  <span
                                    className={`text-[9px] px-1 rounded ${
                                      selected
                                        ? 'bg-white/20 text-white'
                                        : 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                                    }`}
                                  >
                                    양수
                                  </span>
                                )}
                                <span
                                  className={`font-mono-stats text-[10px] ${
                                    selected ? 'text-orange-100' : 'text-slate-400'
                                  }`}
                                >
                                  #{projSlot}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 우측: 상대 구단 → 우리 구단 받는 현금 & 지명권 */}
                  <div className="p-3 rounded border border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/15 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                        상대 구단({targetShort}) → {myShort} 받는 자산
                      </span>
                      <span className="text-[10px] font-mono-stats text-slate-500">
                        {targetShort} 지급 · 수취 요청
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          받는 현금 ({targetShort}에게 요청, 최대 10억):
                        </span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step={0.5}
                            value={receiveCashInclude}
                            onChange={(e) => setReceiveCashClean(Number(e.target.value) || 0)}
                            className="w-20 px-2 py-1 rounded border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-950 font-mono-stats text-right font-bold"
                          />
                          <span className="text-slate-500">억</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {[-1, -0.5, 0.5, 1].map((delta) => (
                          <button
                            key={`recv-${delta}`}
                            type="button"
                            onClick={() => setReceiveCashClean(receiveCashInclude + delta)}
                            className="px-2 py-0.5 rounded border border-emerald-300/80 dark:border-emerald-800/80 bg-white dark:bg-slate-900 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50 font-mono-stats text-[11px] font-semibold cursor-pointer"
                          >
                            {delta > 0 ? `+${delta}억` : `${delta}억`}
                          </button>
                        ))}
                        {receiveCashInclude > 0 && (
                          <button
                            type="button"
                            onClick={() => setReceiveCashClean(0)}
                            className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 text-[11px] cursor-pointer"
                          >
                            초기화
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1.5 pt-1.5 border-t border-emerald-200/70 dark:border-emerald-900/40">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {targetShort} 보유 지명권 요청 (다중 · 타팀 양수 포함):
                        </span>
                        <div className="flex items-center gap-1.5">
                          {receiveDraftPicks.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setReceiveDraftPicks([]);
                                setTradeEval(null);
                              }}
                              className="text-[10px] px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            >
                              초기화 ({receiveDraftPicks.length})
                            </button>
                          )}
                        </div>
                      </div>
                      {targetOwnedDraftPicks.length === 0 ? (
                        <div className="text-[11px] text-slate-400">
                          {targetShort}에 보유 중인 거래 가능 지명권(1~5R)이 없습니다.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {targetOwnedDraftPicks.map((pk) => {
                            const selected = receiveDraftPicks.some(
                              (x) => x.round === pk.round && x.originalTeamId === pk.originalTeamId
                            );
                            const isAcquired = pk.originalTeamId !== targetTeam;
                            const projSlot = projectedDraftSlotForTeam(career, pk.originalTeamId);
                            return (
                              <button
                                key={`recv-pk-${pk.round}-${pk.originalTeamId}`}
                                type="button"
                                onClick={() => {
                                  setTradeEval(null);
                                  setReceiveDraftPicks((prev) => toggleDraftPickAsset(prev, pk));
                                }}
                                className={`px-2 py-1 rounded-md border text-[11px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 ${
                                  selected
                                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                    : isAcquired
                                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                                    : 'bg-white dark:bg-slate-900 border-emerald-300/80 dark:border-emerald-800/80 text-slate-700 dark:text-slate-200 hover:bg-emerald-100/60 dark:hover:bg-emerald-950/40'
                                }`}
                                title={`${KBO_TEAMS[pk.originalTeamId].name} 원소속 ${pk.round}라운드 (예상 라운드 내 ${projSlot}순위)`}
                              >
                                <span>
                                  {isAcquired
                                    ? `${KBO_TEAMS[pk.originalTeamId].shortName} ${pk.round}R`
                                    : `${pk.round}R`}
                                </span>
                                {isAcquired && (
                                  <span
                                    className={`text-[9px] px-1 rounded ${
                                      selected
                                        ? 'bg-white/20 text-white'
                                        : 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                                    }`}
                                  >
                                    양수
                                  </span>
                                )}
                                <span
                                  className={`font-mono-stats text-[10px] ${
                                    selected ? 'text-emerald-100' : 'text-slate-400'
                                  }`}
                                >
                                  #{projSlot}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 현금·지명권 방향 요약 + 현금 자동 조정 + 평가 요청 */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-bold text-slate-600 dark:text-slate-300">거래 자산 요약:</span>
                    {cashInclude > 0 ? (
                      <span className="px-2 py-0.5 rounded bg-orange-500/15 text-orange-700 dark:text-orange-300 font-mono-stats font-bold">
                        {myShort} → {targetShort} 현금 -{cashInclude.toFixed(1)}억 지급
                      </span>
                    ) : receiveCashInclude > 0 ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono-stats font-bold">
                        {targetShort} → {myShort} 현금 +{receiveCashInclude.toFixed(1)}억 수취
                      </span>
                    ) : (
                      <span className="text-slate-500">현금 이동 없음</span>
                    )}
                    {giveDraftPicks.map((pk) => (
                      <span
                        key={`sum-g-${pk.round}-${pk.originalTeamId}`}
                        className="px-2 py-0.5 rounded bg-orange-500/10 text-orange-700 dark:text-orange-300 font-semibold"
                      >
                        {formatDraftPickAssetLabel(pk, career.playerTeamId)} 양도
                      </span>
                    ))}
                    {receiveDraftPicks.map((pk) => (
                      <span
                        key={`sum-r-${pk.round}-${pk.originalTeamId}`}
                        className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                      >
                        {formatDraftPickAssetLabel(pk, targetTeam)} 수취
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        isTradeClosed ||
                        (giveIds.length + receiveIds.length === 0 &&
                          !(giveDraftPicks.length > 0 && receiveDraftPicks.length > 0))
                      }
                      onClick={handleAutoAdjustTradeCash}
                      className="px-3 py-1.5 rounded border border-indigo-500/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 disabled:opacity-40 disabled:cursor-not-allowed font-bold cursor-pointer"
                      title="선택한 선수·지명권의 가치 차액을 계산해 지급 또는 수취 현금을 자동 조정합니다"
                    >
                      가치 차액 현금 자동 조정
                    </button>
                    <button
                      type="button"
                      disabled={isTradeClosed}
                      onClick={handleEvaluateTrade}
                      className="px-4 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isTradeClosed ? '트레이드 기간 종료 (제안 불가)' : '2단계: 상대 구단 평가 요청'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {tradeEval && (
            <div
              className={`p-4 rounded border space-y-3 text-xs ${
                tradeEval.decision === '수락'
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : tradeEval.decision === '조건부'
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-red-500/40 bg-red-500/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold">평가 결과: {tradeEval.decision}</span>
                  {tradeEval.aiStance && (
                    <span className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-semibold">
                      상대 기조: {tradeEval.aiStance}
                    </span>
                  )}
                </div>
                {(() => {
                  const hasFoggedReceive =
                    fogOfWarScouting &&
                    (tradeEval.receiveBreakdowns ?? []).some((b) => {
                      const pl = career.players[b.playerId];
                      return Boolean(pl && getScoutedRatingDisplay(career, pl, true).isFogged);
                    });
                  return (
                    <span className="font-mono-stats">
                      제시 가치 {tradeEval.giveScore} vs 요구 가치{' '}
                      {hasFoggedReceive ? '미정찰' : tradeEval.receiveScore}
                      {tradeEval.giveMarketScore !== undefined && tradeEval.receiveMarketScore !== undefined
                        ? ` (순수 시장지수 ${tradeEval.giveMarketScore} vs ${
                            hasFoggedReceive ? '미정찰' : tradeEval.receiveMarketScore
                          })`
                        : ''}
                      {!hasFoggedReceive && tradeEval.franchiseSymbolicGap && tradeEval.franchiseSymbolicGap > 0
                        ? ` · 프랜차이즈 상징성 +${tradeEval.franchiseSymbolicGap}pt`
                        : ''}
                    </span>
                  );
                })()}
              </div>
              <p>{tradeEval.reason}</p>

              {/* 선수별 트레이드 지수 및 구체적 저평가 사유 */}
              {((tradeEval.giveBreakdowns?.length ?? 0) > 0 || (tradeEval.receiveBreakdowns?.length ?? 0) > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                  {[
                    { title: '제시 선수 가치 분석', list: tradeEval.giveBreakdowns ?? [] },
                    { title: '영입 선수 가치 분석', list: tradeEval.receiveBreakdowns ?? [] },
                  ].map((group) => (
                    <div
                      key={group.title}
                      className="p-2.5 rounded border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 space-y-1.5"
                    >
                      <div className="font-bold text-[11px] text-slate-600 dark:text-slate-300">
                        {group.title}
                      </div>
                      {group.list.map((b) => {
                        const bPl = career.players[b.playerId];
                        const isBreakdownFogged =
                          fogOfWarScouting &&
                          Boolean(bPl && getScoutedRatingDisplay(career, bPl, true).isFogged);
                        return (
                        <div key={b.playerId} className="text-[11px] space-y-0.5">
                          <div className="flex items-center justify-between gap-1 font-mono-stats">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {b.playerName}
                              {b.franchiseTier !== '일반' ? ` (${b.franchiseTier})` : ''}
                            </span>
                            <span className="text-indigo-600 dark:text-indigo-400">
                              {isBreakdownFogged ? '시장 미정찰' : `시장 ${b.skillMarketIndex}`}
                              {!isBreakdownFogged && b.homeClubSymbolicPremium > 0 ? ` · 원소속 +${b.homeClubSymbolicPremium}` : ''}
                              {!isBreakdownFogged && b.tradeRequestRelief > 0 ? ` · 이적요청 -${b.tradeRequestRelief}` : ''}
                            </span>
                          </div>
                          {!isBreakdownFogged && b.lowValueReasons.length > 0 && (
                            <div className="text-[10px] text-rose-600 dark:text-rose-400">
                              사유: {b.lowValueReasons.join(' / ')}
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {/* 라이벌 구단 프랜차이즈 이적 경고 및 계약·기록 보존 안내 */}
              {(() => {
                const rivalry = findRivalryBetween(career, career.playerTeamId, targetTeam);
                const myFranchiseMoving = giveIds
                  .map((id) => career.players[id])
                  .filter((p) => p && evaluateFranchiseStar(career, p).tier !== '일반');
                return (
                  <div className="space-y-1 text-[11px]">
                    {rivalry && myFranchiseMoving.length > 0 && (
                      <div className="p-2 rounded border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold">
                        라이벌 구단({KBO_TEAMS[targetTeam].shortName} · {rivalry.name})으로 프랜차이즈 스타({myFranchiseMoving.map((p) => p.name).join(', ')}) 이적 시 팬 지지율과 구단 평판이 크게 하락하며 특보 이벤트가 발생합니다.
                      </div>
                    )}
                    <div className="text-slate-500">
                      ※ 트레이드 체결 시 이적 선수의 기존 연봉·다년계약·시즌/통산 기록은 100% 그대로 승계되며, KBO 경쟁균형세 예외 선수 지정과는 별도로 관리됩니다.
                    </div>
                  </div>
                );
              })()}

              {tradeEval.decision === '조건부' && tradeEval.counterOffer && (
                <div className="p-3 rounded border border-amber-500/50 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-amber-700 dark:text-amber-300">
                      상대 구단 역제안 도착 (재협상 또는 즉시 수락 가능)
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                      {tradeEval.counterOffer.description}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const co = tradeEval.counterOffer!;
                        if (co.extraCashBillion) {
                          const need = co.extraCashBillion;
                          if (receiveCashInclude > 0) {
                            const cut = Math.min(receiveCashInclude, need);
                            const nextRecv = Number((receiveCashInclude - cut).toFixed(1));
                            const rem = Number((need - cut).toFixed(1));
                            setReceiveCashInclude(nextRecv);
                            if (rem > 0) {
                              setCashInclude((prev) => Math.min(10, Number((prev + rem).toFixed(1))));
                            }
                          } else {
                            setCashInclude((prev) =>
                              Math.min(10, Number((prev + need).toFixed(1)))
                            );
                          }
                        }
                        if (co.requestedPickRound) {
                          const reqPick = resolveOwnedPickForRound(
                            myOwnedDraftPicks,
                            career.playerTeamId,
                            co.requestedPickRound
                          );
                          if (reqPick) {
                            setGiveDraftPicks((prev) =>
                              prev.some(
                                (p) => p.round === reqPick.round && p.originalTeamId === reqPick.originalTeamId
                              )
                                ? prev
                                : [...prev, reqPick]
                            );
                          }
                        }
                        if (co.requestedPlayerId && !giveIds.includes(co.requestedPlayerId)) {
                          setGiveIds((prev) => [...prev, co.requestedPlayerId!]);
                        }
                        setTradeEval(null);
                        setNotice({
                          type: 'ok',
                          text: '상대 역제안 조건을 협상안에 반영했습니다. 선수·현금·지명권을 추가 조정한 뒤 재평가를 요청하세요.',
                        });
                      }}
                      className="px-3 py-1.5 rounded border border-amber-600 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 font-bold"
                    >
                      역제안 조건 반영 (재협상)
                    </button>
                    <button
                      type="button"
                      disabled={isTradeClosed}
                      onClick={() => handleExecuteTrade(true)}
                      className="px-3.5 py-1.5 rounded bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white font-bold"
                    >
                      역제안 즉시 수락·체결
                    </button>
                  </div>
                </div>
              )}
              {tradeEval.decision === '수락' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isTradeClosed}
                    onClick={() => handleExecuteTrade(false)}
                    className="px-4 py-2 rounded team-accent-btn font-bold disabled:opacity-40"
                  >
                    3단계: 트레이드 최종 실행 승인
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      )}

      {/* TAB 6: WAIVER MARKET & RELEASE RECOMMENDATIONS (계약·FA·트레이드 통합) */}
      {subTab === 'waiver' && (
        <div className="space-y-4">
          <div className="bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-md px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-bold text-slate-900 dark:text-white">KBO 공식 웨이버 규정</span>
            <span>· 공시 즉시 선수단 제외 · 7일간 영입 신청 접수</span>
            <span>· 복수 신청 시 하위 순위 구단 우선</span>
            <span>· 이적료 {KBO_WAIVER_FEE_MANWON}만 원 + 기존 계약 승계</span>
            <span>· 영입 후 60일 재웨이버 금지</span>
            <span>· 8월 1일 이후 이적 시 포스트시즌 출전 제한</span>
            <span>· 미영입 시 자유계약 전환(당해 시즌 KBO 계약 불가)</span>
          </div>

          {releaseRecommendations.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-rose-500/40 rounded-md p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                  <UserMinus className="w-4 h-4" />
                  단장실 방출 추천 선수 ({releaseRecommendations.length}명)
                </h3>
                <span className="text-[11px] text-slate-500">
                  나이·능력치·시즌 성적·연봉 효율 종합 분석
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {releaseRecommendations.map((rec) => {
                  const lock = getReWaiverRestrictionStatus(rec.player, currentDateIso);
                  return (
                    <div
                      key={rec.player.id}
                      className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectPlayer?.(rec.player.id)}
                            className="font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 hover:underline text-left"
                          >
                            {rec.player.name} ({rec.player.position} · {rec.player.age}세)
                          </button>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              rec.priority === '방출 권장'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {rec.priority}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">{rec.reason}</div>
                        <div className="text-[11px] font-mono-stats text-emerald-700 dark:text-emerald-400">
                          OVR {rec.player.ability}/{rec.player.potential} · {rec.salaryReliefText}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={lock.blocked}
                        onClick={() => handleReleaseWaiver(rec.player.id)}
                        className="w-full py-1.5 rounded border border-rose-500/50 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white font-bold transition-colors disabled:opacity-40"
                      >
                        {lock.blocked
                          ? `60일 재웨이버 금지 (D-${lock.remainingDays})`
                          : '방출(웨이버 공시) 실행'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-emerald-600" />
                KBO 웨이버 공시 시장 ({(career.waiverPool ?? []).length}명)
              </h3>
              <p className="text-xs text-slate-500">
                공시 후 7일간 영입 신청을 접수하며, 마감 시점에 신청 구단 중 하위 순위 구단이 이적료 {KBO_WAIVER_FEE_MANWON}만 원으로 기존 계약을 승계합니다.
              </p>
              {(career.waiverPool ?? []).length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded">
                  현재 웨이버 공시 중인 선수가 없습니다. 시즌 진행 시 타 구단 방출 선수가 수시로 등록됩니다.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[420px] overflow-y-auto overscroll-contain pr-1">
                  {(career.waiverPool ?? []).map((w) => {
                    const daysLeft = w.expiresDate
                      ? Math.max(0, diffCalendarDaysIso(currentDateIso, w.expiresDate))
                      : Math.max(0, w.expiresAtRound - career.gamesPlayed);
                    const alreadyApplied = (w.claimTeamIds ?? []).includes(career.playerTeamId);
                    const claimCount = (w.claimTeamIds ?? []).length;
                    const inheritedSalary =
                      w.preservedContract?.annualSalary ?? w.player.contract?.annualSalary ?? 0.35;
                    const inheritedYears =
                      w.preservedContract?.yearsRemaining ??
                      Math.max(1, w.player.contract?.yearsRemaining ?? 1);
                    const postAug1 = isPostAugustFirstTransfer(currentDateIso, career.season);

                    return (
                      <div key={w.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <PlayerPortrait
                            player={w.player}
                            season={career.season}
                            size="xs"
                            showTeamBadge={false}
                            showSourceTag={false}
                          />
                          <div className="min-w-0 space-y-0.5">
                          <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                            <span>
                              {w.player.name} ({w.player.position} · {w.player.age}세)
                            </span>
                            <span className="text-[10px] font-mono-stats px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              마감 D-{daysLeft}
                            </span>
                            {claimCount > 0 && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                신청 {claimCount}구단
                              </span>
                            )}
                            {postAug1 && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400">
                                PS 출전제한
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            원소속 {KBO_TEAMS[w.fromTeamId]?.shortName ?? w.fromTeamId} · OVR {fmtScoutOvrPot(w.player)} · 이적료{' '}
                            <span className="font-mono-stats font-semibold text-slate-900 dark:text-white">
                              {w.claimFeeManwon ?? KBO_WAIVER_FEE_MANWON}만 원
                            </span>{' '}
                            · 승계 연 {inheritedSalary}억({inheritedYears}년)
                          </div>
                        </div>
                        </div>
                        <button
                          type="button"
                          disabled={w.fromTeamId === career.playerTeamId || alreadyApplied}
                          onClick={() => handleApplyWaiver(w.id)}
                          className="px-3 py-1 rounded text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-45 shrink-0"
                        >
                          {w.fromTeamId === career.playerTeamId
                            ? '자구단 공시'
                            : alreadyApplied
                            ? '영입 신청됨'
                            : '7일 영입 신청'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {(() => {
              const filteredReleasable = domesticReleasable.filter((p) =>
                matchesQuery(waiverReleaseSearch, p.name, p.position, p.rosterTier, p.uniformNumber)
              );
              return (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <UserMinus className="w-4 h-4 text-rose-600" />
                    소속 국내 선수 방출 (웨이버 공시)
                  </h3>
                  <span className="text-[11px] font-mono-stats font-bold text-slate-500">
                    표시 {filteredReleasable.length} / 등록 {domesticReleasable.length}명
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  웨이버 공시 즉시 선수단에서 제외되며 7일간 타 구단 영입 신청을 받습니다 (웨이버 영입 후 60일간 재공시 금지).
                </p>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={waiverReleaseSearch}
                    onChange={(e) => setWaiverReleaseSearch(e.target.value)}
                    placeholder="방출 대상 선수 이름·포지션 검색"
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div
                data-testid="waiver-releasable-scroll-list"
                className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[420px] overflow-y-auto overscroll-contain px-4"
              >
                {filteredReleasable.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    검색 조건에 해당하는 소속 선수가 없습니다.
                  </div>
                ) : (
                filteredReleasable.map((p) => {
                  const lock = getReWaiverRestrictionStatus(p, currentDateIso);
                  return (
                    <div key={p.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectPlayer?.(p.id)}
                          className="font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 hover:underline shrink-0 whitespace-nowrap"
                        >
                          {p.name}
                        </button>
                        <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                        <PlayerCompactTag career={career} player={p} />
                        <span className="text-slate-500 shrink-0">
                          {p.position} · {p.age}세 · {p.rosterTier} · OVR {p.ability}
                        </span>
                        {lock.blocked && (
                          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                            · 60일 제한
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={lock.blocked}
                        onClick={() => handleReleaseWaiver(p.id)}
                        className="px-2.5 py-1 rounded text-xs font-semibold border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white transition-colors disabled:opacity-40 shrink-0"
                      >
                        {lock.blocked ? '60일 제한' : '웨이버 공시'}
                      </button>
                    </div>
                  );
                })
                )}
              </div>
            </div>
              );
            })()}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-slate-500" />
                웨이버 미영입 자유계약선수 · 독립리그 · 은퇴 현황 ({(career.unclaimedFreeAgents ?? []).length}명)
              </h3>
              <span className="text-[11px] text-slate-500">
                당해 시즌 계약 불가 · 시즌 종료 후 자동 해제 · 장기 미계약 시 독립리그 진출 또는 은퇴
              </span>
            </div>
            {(career.unclaimedFreeAgents ?? []).length === 0 ? (
              <div className="py-5 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded">
                아직 7일 미영입으로 자유계약 전환된 선수가 없습니다.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[320px] overflow-y-auto overscroll-contain pr-1">
                {(career.unclaimedFreeAgents ?? []).map((fa) => {
                  const canSign =
                    career.season >= fa.eligibleSeason &&
                    (fa.status === '계약가능' || fa.status === '독립리그');
                  const badgeClass =
                    fa.status === '당해시즌계약금지'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : fa.status === '계약가능'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      : fa.status === '독립리그'
                      ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400'
                      : fa.status === '재계약완료'
                      ? 'bg-teal-500/15 text-teal-700 dark:text-teal-400'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500';
                  return (
                    <div key={fa.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                          <span>
                            {fa.player.name} ({fa.player.position} · {fa.player.age}세)
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${badgeClass}`}>
                            {fa.status}
                          </span>
                          {fa.independentClubName && fa.status === '독립리그' && (
                            <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                              {fa.independentClubName}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          전 {KBO_TEAMS[fa.formerTeamId]?.shortName ?? fa.formerTeamId} · OVR {fmtScoutOvrPot(fa.player)} · {fa.statusNote}
                        </div>
                      </div>
                      {fa.status !== '은퇴' && fa.status !== '재계약완료' && (
                        <button
                          type="button"
                          disabled={!canSign}
                          onClick={() => handleSignUnclaimedFa(fa.id)}
                          className="px-3 py-1 rounded text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 shrink-0"
                        >
                          {canSign ? '자유계약 영입' : `${fa.eligibleSeason}시즌부터 계약 가능`}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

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

      {longTermTargetId && career.players[longTermTargetId] && (
        <LongTermContractModal
          career={career}
          player={career.players[longTermTargetId]}
          fogOfWarScouting={fogOfWarScouting}
          onClose={() => setLongTermTargetId(null)}
          onSigned={(nextCareer, backupSnapshot, summary) => {
            setProtectedSelection([]);
            onUpdateCareer(nextCareer, backupSnapshot);
            setNotice({ type: 'ok', text: summary });
            setLongTermTargetId(null);
          }}
        />
      )}
    </div>
  );
};
