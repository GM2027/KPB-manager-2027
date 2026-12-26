import { addSeasonReportExpenseInPlace, archiveSeasonReportInPlace } from './seasonReportEngine';
import { setPositionTrainingInPlace } from './playerDevelopmentEngine';
import { applyPinnedOrder, getActiveLineupPins, syncLineupPinsToLineupInPlace } from './lineupPinEngine';
import type { ContractIncentiveConditionCode } from '../types/kbo';
import { runAiStructuredLongTermExtensionsInPlace } from './longTermContractEngine';
import { queueMediaInterviewInPlace } from './mediaInterviewEngine';
import { isPlayerBlockedFromFirstTeamByRehab } from './injuryRehabEngine';
import { isBattingFocus, isStuffFocus, recommendTrainingFocus } from './trainingFocus';
import { syncCareerContractEndSeasonsInPlace } from './contractSeasonSync';
import { computeStagnantSeasons, isRookieGrowthProtected, STAGNANT_SEASONS_FOR_POT_DECLINE } from './youngPlayerGrowth';
import { getMlbPostingSeasonLimit } from './mlbPostingLimit';
import { extendUnresolvedCoachContractsInPlace, processCoachMarketOffseasonInPlace } from './coachMarketEngine';
import { cloneCareerState } from './cloneCareerState';
import { processOffseasonAiClubTradesInPlace } from './aiClubTradeEngine';
import {
  getPendingIncomingTradeOffers,
  pruneInvalidPendingIncomingOffersInPlace,
  refreshIncomingTradeOffers,
} from './incomingTradeEngine';
import {
  generateVirtualBirthDate,
  getCareerCurrentIsoDate,
  resolveAgeAtDate,
  syncAllAgesToDateInPlace,
} from './ageEngine';
import {
  ensureStadiumSystemInPlace,
  processStadiumOffseasonRolloverInPlace,
} from './stadiumManagementEngine';
import { TICKET_SEAT_TIERS } from '../data/stadiumCatalog';
import { getRookieDraftScheduleInfo } from './calendarEngine';
import { isMilitaryServing } from './militaryEngine';
import { joinPendingDraftedRookiesInPlace } from './rookieJoinEngine';
import {
  buildCoachSubRatings,
  COACH_ROLE_METADATA,
  COACH_ROLES,
  collectOccupiedRealCoachSeedNames,
  ensureBenchCoachesInPlace,
  EXTENDED_COACH_ROLES,
  isFieldPromotableCoachRole,
  REAL_FA_COACH_SEEDS,
  toCoach,
} from '../data/coachesData';
import { createFreshDraftState } from '../data/draftPool';
import { resolveCandidateHandedness, resolveForeignCandidateHandedness } from '../utils/handedness';
import {
  CORPORATE_SPONSORS,
  DEFAULT_ACTIVE_SPEND_IDS,
  DEFAULT_INVESTMENTS,
  FACILITY_UPGRADES,
  getTeamSponsorChoices,
  ONE_TIME_SPEND_OPTIONS,
  OneTimeSpendDef,
  TEAM_STARTING_CASH_BILLION,
} from '../data/financesData';
import {
  FOREIGN_SCOUT_POOL,
  ForeignScoutCandidate,
  FUTURES_TEAM_IDS,
  FUTURES_TEAMS_META,
  generateVirtualForeignMarket,
  getActiveFuturesTeamIds,
  getActiveTeamIds,
  HISTORICAL_BASELINE_CHAMPIONS,
  isExpansionCareer,
  KBO_TEAMS,
  MLB_CLUBS,
  TEAM_IDS,
} from '../data/kboTeams';
import { computeExpansionSpecialSupportForSeason } from '../data/expansionRegionsData';
import {
  freeGameDayActiveSlotInPlace,
  getKboFirstTeamLimits,
  getTeamForeignQuotaLimits,
  normalizeGameDayActiveInPlace,
  KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT,
  KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT,
} from './expansionRules';
import {
  allocateUniqueVirtualForeignPortraitUrl,
  collectUsedVirtualPortraitUrls,
  normalizeVirtualPortraitNationality,
  normalizeVirtualPortraitPath,
  VIRTUAL_FOREIGN_PORTRAIT_POOLS,
} from '../data/virtualForeignPortraits';
import { assignUniqueVirtualRookiePortraitInPlace } from '../data/virtualRookiePortraits';
import {
  allocateTeamUniformNumber,
  commitSeasonStatsToCareer,
  createEmptyCareerBatterStats,
  createEmptyCareerPitcherStats,
  deduplicateAllTeamsUniformNumbersInPlace,
  ensurePlayerRichMetadata,
  ensurePlayerUniformNumberUniqueInPlace,
  isCareerBatterStatsObj,
  isCareerPitcherStatsObj,
  sanitizeCareerBatterStats,
  sanitizeCareerPitcherStats,
} from '../data/playerMetadata';
import { getKboMinSalaryBillion, sanitizeCareerOvrPotInPlace } from '../data/v18Importer';
import {
  adjustAiClubFinancesInPlace,
  resetClubFinancesForNewSeasonInPlace,
} from './clubFinancesEngine';
import {
  detachDepartedPlayerFromClubInPlace,
  hasNonEmptySeasonStats,
  prunePlayerFromPendingFaCompensationPicksInPlace,
  resetPlayerSeasonStatsInPlace,
} from './departedPlayerCleanup';
import {
  calculateExactFaContractBreakdown,
  evaluateFaGradeAndComp,
  FaContractBreakdown,
  getFaMarketCycleSeason,
  getMaxRealisticFaYears,
  getTeamExternalFaSigningCount,
  markFaNegotiationSignedInPlace,
  MAX_EXTERNAL_FA_PER_CLUB,
  RealisticFaValuation,
  resolveRemainingAiFaCompetitionInPlace,
  syncFaCompetitionMarketInPlace,
} from './faCompetitionEngine';
import {
  ensureLeagueAcquisitionsInPlace,
  recordLeagueAcquisitionInPlace,
} from './leagueAcquisitionsEngine';
import { isLifetimeOneClubFaRetentionPlayer } from './franchiseStarEngine';
import { getScoutedRatingDisplay, getScoutedSortValues } from './scoutingFogEngine';
import { assignTeamBullpenRolesInPlace } from './pitchingUsageEngine';
import { optimizeBattingLineup } from './lineupOptimizer';
import {
  ensureCareerOotpRatingsInPlace,
  ensurePlayerOotpRatingsInPlace,
  evolvePlayerOotpSubRatingsInPlace,
  syncLegacyRatingsFromOotpInPlace,
} from './ootpRatingsEngine';
import { getEffectiveHitterPrimaryPosition, reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import {
  processWaiverLifecycleInPlace,
  unlockUnclaimedFreeAgentsForNewSeasonInPlace,
} from './waiverEngine';
import {
  getBreakoutSalaryDemandBoostPct,
  rolloverUnexpectedBreakoutsForNewSeasonInPlace,
} from './unexpectedStarEngine';
import { getRivalryEffectProfile, resetRivalriesForNewSeason } from './rivalryEngine';
import {
  AwardEntry,
  BatterStats,
  CareerSave,
  ClubInvestments,
  Coach,
  GamePhase,
  ManagerOfYearAward,
  PitcherStats,
  Player,
  Position,
  PostingOffer,
  PostingRecord,
  RosterTier,
  SeasonAwards,
  TeamId,
  TicketPricePolicy,
  TradeDraftPickAsset,
  TradePlayerValuationBreakdown,
  TrainingFocus,
  VirtualForeignPoolItem,
} from '../types/kbo';
import {
  archiveCompletedSeasonRecords,
  buildInitialOwnerEval,
  computeReverseDraftOrder,
  emptyFuturesStats,
  ensureFranchiseState,
  ensureSeasonDevelopmentalMarket,
  evolveAnnualKboRules,
  fireAndReplaceClubManager,
  isManagerInHoneymoonSeason,
  generateEndOfSeasonPostingRequests,
  getActiveKboRuleModifiers,
  getTeamRetiredNumbers,
  inductRetiredLegendsToHof,
  processMandatorySangmuEnlistments,
  computeSangmuScreening,
  SangmuScreening,
  processOffseasonOtherClubMlbPostings,
  processOverseasTrainingReturns,
  processSangmuDischarges,
  prunePreviousSeasonNewsInPlace,
  pushNews,
  recordMlbExportPlayer,
  syncMlbExportsWithOverseasInPlace,
  unlockTrophy,
  isPlayerOnNationalTeamDuty,
  hasPlayerAttemptedMlbPosting,
  isPlayerActiveFaStatus,
} from './franchiseSystems';
export { hasPlayerAttemptedMlbPosting, isPlayerActiveFaStatus };
import { buildInitialPlayerTeamHistory } from './leagueLifeEngine';
import {
  buildLeagueEnvironment,
  buildRetirementCeremony,
  computeFaQualification,
  computePlayerSalaryDemand,
  computePlayerTradeValue,
  computeSalaryCapSummary,
  DIFFICULTY_CONFIG,
  enforceClubOfficial68CapInPlace,
  ensureDeepFranchiseState,
  evaluatePlayerContractAcceptance,
  isCurrentSeasonRookieTradeProtected,
  processExpiredFaCompensationDeadlinesInPlace,
  reassignNonConflictingUniformNumber,
  runAiClubsOverseasReturneeMarketInPlace,
  syncEligibleAlumniToOverseasReturnPoolInPlace,
  validateTradeCompliance,
} from './deepFranchise';
import {
  injectUndraftedUlsanPlayersIntoDraft,
  markUlsanPlayerDrafted,
  resetUlsanWhalesForNewSeason,
} from './specialFuturesEngine';
import { isReleasedPlayerBoundForUlsan, tryJoinReleasedPlayerToUlsanInPlace } from './ulsanWhalesSeasonEngine';
import {
  appendPlayerTeamHistoryInPlace,
  assignRetiredPlayerCareerInPlace,
  doesTeamOwnUpcomingDraftPick,
  ensureDraftPickProvenanceInPlace,
  getOffseason8StepReadiness,
  getTeamOwnedUpcomingDraftPicks,
  markReleasedPlayerSignedInPlace,
  processOffseasonReleasedPlayersInPlace,
  processOffseasonRetiredCareersInPlace,
  recordDraftPickTradeInPlace,
  recordRookieSigningBonusTop10InPlace,
  selectAnnualTopAmateurProspectsInPlace,
  syncActingCaptainInPlace,
  TRADEABLE_DRAFT_PICK_MAX_ROUND,
  unveilAnnualClubUniformsInPlace,
} from './leagueLifeEngine';
import {
  applyCompetitiveBalanceDraftPenalties,
  autoSettleUnpaidObligationsInPlace,
  ensureCompetitiveBalanceState,
  executeAtomicCareerMutation,
  getAnnualKboFloorBillion,
  getCurrentCareerDate,
  getDraftPickingTeamForSlot,
  getPlayerClubTenureSeasons,
  settleSeasonCompetitiveBalance,
} from './salaryCapEngine';
import {
  applyDevelopmentalConversionInPlace,
  checkDevelopmentalConversionEligibility,
} from './developmentalEngine';
import {
  applyFranchiseStarTransferConsequencesInPlace,
  evaluateLegendTradeAvailability,
  evaluatePlayerTradeValuationDetailed,
  inductPlayerToClubLegendsHofInPlace,
  reevaluateLeagueFranchiseProtectionInPlace,
} from './franchiseStarEngine';
import {
  confirmAwardsCeremonyAndEnterOffseason,
  runOfficialSeasonAwardsCeremonyInPlace,
  syncSeasonRookieEligibilityInPlace,
} from './kboAwardsEngine';
import {
  evaluateForeignPlayerSeasonOutcome,
  processAiClubsOffseasonForeignDecisionsInPlace,
  processForeignPlayersMlbExportInPlace,
  quoteForeignPlayerRenewal,
  reconcileAiForeignSlotsInPlace,
  renewForeignPlayerContract,
} from './foreignLifecycleEngine';
export {
  evaluateForeignPlayerSeasonOutcome,
  quoteForeignPlayerRenewal,
  renewForeignPlayerContract,
};
import {
  canHoldPlayerMeeting,
  conductGmPlayerMeeting,
  getDissatisfactionLevel,
  getPlayerDissatisfaction,
  recordPlayerDemotionDissatisfactionInPlace,
  resetPlayerDissatisfactionOnTransferInPlace,
  syncPlayerMoraleFromDissatisfaction,
} from './dissatisfactionEngine';
export {
  canHoldPlayerMeeting,
  conductGmPlayerMeeting,
  confirmAwardsCeremonyAndEnterOffseason,
  getDissatisfactionLevel,
  getPlayerDissatisfaction,
};
import {
  advanceAmateurAndOverseasSeasonInPlace,
  ensureAmateurAndOverseasStateInPlace,
  integrateAmateurAndOverseasIntoDraftCandidates,
  markAmateurOrOverseasDraftedInPlace,
} from './amateurOverseasEngine';
import {
  ALL_FIELD_POSITIONS,
  ALL_HITTER_LINEUP_POSITIONS,
  ensurePlayerPositionProficiencyInPlace,
  getPositionProficiency,
} from './positionEngine';
import {
  addDaysToIsoDate,
  getKboFaCompensationRuleForSeason,
  getPriorFaQualificationCount,
} from './faCompensationEngine';
import { cancelActiveMlbPostingsForPlayerInPlace } from './departedPlayerCleanup';
import { allocatePermanentPlayerId } from './playerRegistry';
import { SeededRng } from './rng';
import { renewClubInvestmentsForSeasonInPlace } from './clubInvestmentEngine';
import { describeSeasonBudgetHeadline, settleAndAllocateSeasonBudgetsInPlace } from './seasonBudgetEngine';
import { applyAiClubCampDevelopmentInPlace } from './leagueLifeEngine';
import { generateRegularSeasonSchedule } from './schedule';
import {
  calcAVG,
  calcERA,
  calcOPS,
  computeLeaderboards,
  computeStandings,
  emptyBatterStats,
  emptyPitcherStats,
  formatIP,
  formatRate2,
  formatRate3,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
  isTwoWayAutoDual,
} from './stats';

function cloneCareer(c: CareerSave): CareerSave {
  return cloneCareerState(c);
}

function bumpVersion(v: string): string {
  const m = v.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return `${v}.1`;
  return `v${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
}

export function setCareerPhase(career: CareerSave, nextPhase: GamePhase): CareerSave {
  const next = cloneCareer(career);
  next.phase = nextPhase;
  next.updatedAt = new Date().toISOString();
  return next;
}

export function getAvailableFaCoaches(career: CareerSave): Coach[] {
  const sortDesc = (list: Coach[]) =>
    list
      .filter((c) => !c.isVirtual && !(c.careerNote ?? '').startsWith('가상('))
      .sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko'));
  if (Array.isArray(career.faCoaches)) {
    return sortDesc([...career.faCoaches]);
  }
  const activeNames = collectOccupiedRealCoachSeedNames(career, { includeFa: false });
  return sortDesc(
    REAL_FA_COACH_SEEDS.filter((s) => !activeNames.has(s.name)).map((s, idx) =>
      toCoach(s, 'FA', `fa-${s.role}-${idx}-${s.name}`, false, false)
    )
  );
}

export function applyStaffSelection(
  career: CareerSave,
  selectedCoaches: Coach[]
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const teamId = next.playerTeamId;

  const prevTeamCoaches = next.coaches[teamId] ?? [];
  const selectedIds = new Set(selectedCoaches.map((c) => c.id));
  const selectedNames = new Set(selectedCoaches.map((c) => c.name));

  let faPool = [...getAvailableFaCoaches(next)].filter(
    (fc) => !selectedIds.has(fc.id) && !selectedNames.has(fc.name)
  );

  // Move any replaced incumbent coach into the FA pool
  for (const oldC of prevTeamCoaches) {
    if (!selectedNames.has(oldC.name)) {
      faPool.push({
        ...oldC,
        teamId: 'FA',
        confirmed: false,
        isIncumbent: false,
        careerNote: oldC.careerNote ?? `FA · 전 ${teamId} ${oldC.role}`,
      });
    }
  }

  next.faCoaches = faPool;
  next.coaches[teamId] = selectedCoaches.map((c) => ({
    ...c,
    teamId,
    confirmed: true,
  }));

  const staffDateIso = getCareerCurrentIsoDate(next);
  const totalCost = selectedCoaches.reduce((s, c) => s + c.totalBillion, 0);
  const bonusCost = Number(
    selectedCoaches.reduce((s, c) => s + Math.max(0, c.signingBonusBillion ?? 0), 0).toFixed(2)
  );
  const existingCoachOb = next.finances.obligations.find((o) => o.id === `ob-staff-${next.season}`);
  let staffAutoSettled = false;
  if (!existingCoachOb && bonusCost > 0) {
    next.finances.obligations.push({
      id: `ob-staff-${next.season}`,
      label: `${next.season} 지도자 선임 계약금 (${selectedCoaches.map((c) => c.name).join('·')})`,
      currency: 'KRW',
      amount: bonusCost,
      paidAmount: 0,
    });
    next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + bonusCost).toFixed(2));
    const autoRes = autoSettleUnpaidObligationsInPlace(next, {
      dateIso: staffDateIso,
      logSummary: false,
    });
    staffAutoSettled = autoRes.settledCount > 0;
  }

  next.transactionLogs.unshift({
    id: `tx-staff-${Date.now()}`,
    date: staffDateIso,
    type: '계약',
    teamId,
    summary: `코칭스태프 선임 확정: ${selectedCoaches.map((c) => `${c.role} ${c.name}`).join(', ')}`,
    detail:
      bonusCost <= 0
        ? `총 약정 ${totalCost.toFixed(1)}억 원 (연봉 시즌 분할 정산)`
        : staffAutoSettled
        ? `총 약정 ${totalCost.toFixed(1)}억 원 중 계약금 ${bonusCost.toFixed(1)}억 원 정산 완료 (연봉 시즌 분할 지급 · 잔액 ${next.finances.cashBalanceBillion?.toFixed(2)}억 원)`
        : `총 약정 ${totalCost.toFixed(1)}억 원 중 계약금 ${bonusCost.toFixed(1)}억 원 (현금 확보 시 자동 결제 대기 · 연봉 시즌 분할 지급)`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function terminateCoachContract(
  career: CareerSave,
  coachId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const teamId = career.playerTeamId;
  const currentList = career.coaches[teamId] ?? [];
  const target = currentList.find((c) => c.id === coachId);
  if (!target) {
    throw new Error('해지할 코칭스태프를 찾을 수 없습니다.');
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);

  next.coaches[teamId] = (next.coaches[teamId] ?? []).filter((c) => c.id !== coachId);

  const faPool = getAvailableFaCoaches(next).filter((c) => c.name !== target.name);
  faPool.unshift({
    ...target,
    teamId: 'FA',
    confirmed: false,
    isIncumbent: false,
    isActingManager: false,
    careerNote: `FA · 전 ${KBO_TEAMS[teamId].shortName} ${target.role}`,
  });
  next.faCoaches = faPool;

  next.transactionLogs.unshift({
    id: `tx-coach-fire-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '계약',
    teamId,
    summary: `코칭스태프 계약 해지: ${target.role} ${target.name} → FA 시장 전환`,
    detail: `기존 미지급 장부는 자동 상계되지 않으며 해당 보직은 FA 영입 전까지 공석입니다.`,
  });
  if (target.role === '감독') {
    queueMediaInterviewInPlace(next, 'MANAGER_CHANGE', {
      managerName: `${target.name} 감독 경질`,
    });
  }

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function hireFaCoach(
  career: CareerSave,
  faCoachId: string,
  params: {
    years: number;
    annualSalaryBillion: number;
    signingBonusBillion: number;
    replaceExisting?: boolean;
  }
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const faList = getAvailableFaCoaches(career);
  const target = faList.find((c) => c.id === faCoachId);
  if (!target) {
    throw new Error('영입할 FA 지도자를 찾을 수 없습니다.');
  }

  const teamId = career.playerTeamId;
  const currentRoleCoach = (career.coaches[teamId] ?? []).find((c) => c.role === target.role);
  if (currentRoleCoach && !params.replaceExisting) {
    throw new Error(
      `현재 ${target.role} 보직에 ${currentRoleCoach.name} 코치가 계약 중입니다. 먼저 계약 해지하거나 교체 영입을 선택하세요.`
    );
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);

  let nextFa = getAvailableFaCoaches(next).filter((c) => c.id !== faCoachId);
  let nextTeamCoaches = [...(next.coaches[teamId] ?? [])];

  if (currentRoleCoach) {
    nextTeamCoaches = nextTeamCoaches.filter((c) => c.id !== currentRoleCoach.id);
    nextFa.unshift({
      ...currentRoleCoach,
      teamId: 'FA',
      confirmed: false,
      isIncumbent: false,
      isActingManager: false,
      careerNote: `FA · 전 ${KBO_TEAMS[teamId].shortName} ${currentRoleCoach.role}`,
    });
  }

  const years = Math.max(1, Math.min(5, Math.round(params.years)));
  const annual = Math.max(0.5, Number(params.annualSalaryBillion));
  const bonus = Math.max(0, Number(params.signingBonusBillion));
  const totalBillion = Number((years * annual + bonus).toFixed(2));

  const signedCoach: Coach = {
    ...target,
    teamId,
    contractYears: years,
    annualSalaryBillion: annual,
    signingBonusBillion: bonus,
    totalBillion,
    confirmed: true,
    isIncumbent: false,
    isActingManager: false,
    careerNote: `${KBO_TEAMS[teamId].shortName} ${target.role} 계약`,
  };

  const roleOrder = (role: Coach['role']) => COACH_ROLES.indexOf(role);
  nextTeamCoaches.push(signedCoach);
  nextTeamCoaches.sort((a, b) => roleOrder(a.role) - roleOrder(b.role));

  next.coaches[teamId] = nextTeamCoaches;
  next.faCoaches = nextFa;

  // 은퇴 레전드가 FA 코치 시장에서 선임/교체된 경우 hiredPostRetirementRole 및 은퇴 진로 추적기 동기화 (중복 선임 차단)
  for (const rp of Object.values(next.players)) {
    if (rp.rosterTier !== '은퇴') continue;
    if (signedCoach.id.includes(rp.id) || rp.name === signedCoach.name) {
      rp.hiredPostRetirementRole = signedCoach.role;
      const retEntry = next.retiredCareerTracker?.find(
        (r) => r.playerId === rp.id || r.playerName === rp.name
      );
      if (retEntry) {
        retEntry.careerPath = '프로야구 코치';
        retEntry.currentAffiliation = KBO_TEAMS[teamId].name;
        retEntry.currentRoleLabel = signedCoach.role;
        retEntry.coachId = signedCoach.id;
      }
    } else if (
      currentRoleCoach &&
      (currentRoleCoach.id.includes(rp.id) || rp.name === currentRoleCoach.name)
    ) {
      rp.hiredPostRetirementRole = undefined;
    }
  }

  const hireDate = getCareerCurrentIsoDate(next);
  let hireAutoRes = { settledCount: 0 };
  if (bonus > 0) {
    next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + bonus).toFixed(2));
    next.finances.obligations.push({
      id: `ob-coach-hire-${signedCoach.id}-${Date.now()}`,
      label: `FA ${signedCoach.role} ${signedCoach.name} 계약금 (${years}년 연 ${annual}억 + 계약금 ${bonus}억)`,
      currency: 'KRW',
      amount: Number(bonus.toFixed(2)),
      paidAmount: 0,
    });
    hireAutoRes = autoSettleUnpaidObligationsInPlace(next, {
      dateIso: hireDate,
      logSummary: false,
    });
  }

  next.transactionLogs.unshift({
    id: `tx-coach-hire-${Date.now()}`,
    date: hireDate,
    type: '계약',
    teamId,
    summary: `FA ${signedCoach.role} ${signedCoach.name} 영입 확정 (${years}년 총액 ${totalBillion.toFixed(1)}억 원)`,
    detail:
      (currentRoleCoach
        ? `기존 ${currentRoleCoach.name} 해지(FA 전환) 후 교체 선임 · `
        : `공석 보직 선임 · `) +
      (bonus <= 0
        ? `계약금 없음 (연봉 시즌 분할 정산)`
        : hireAutoRes.settledCount > 0
        ? `계약금 ${bonus.toFixed(1)}억 원 자동 정산 완료 (연봉 시즌 분할 지급 · 잔액 ${next.finances.cashBalanceBillion?.toFixed(2)}억 원)`
        : `계약금 ${bonus.toFixed(1)}억 원 현금 확보 시 자동 결제 대기 (연봉 시즌 분할 지급)`),
  });
  if (signedCoach.role === '감독') {
    queueMediaInterviewInPlace(next, 'MANAGER_CHANGE', {
      managerName: `${signedCoach.name} 신임 감독 선임`,
    });
  }

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function canRecruitOtherClubCoachPhase(phase: CareerSave['phase']): boolean {
  return phase !== 'REGULAR_SEASON' && phase !== 'POSTSEASON';
}

export function getOtherClubCoachBuyoutBillion(
  coach: Pick<Coach, 'role' | 'contractYears'>,
  targetRole: Coach['role']
): number {
  if ((coach.contractYears ?? 1) <= 1) return 0;
  const isPromotion =
    targetRole === '감독' || (targetRole === '수석코치' && coach.role !== '수석코치');
  return isPromotion ? 0.8 : 1.5;
}

/**
 * 오프시즌 / 시즌 개막 준비 단계에서 타 KBO 구단 코치(감독 제외)를 공정한 조건으로 영입
 * - 시즌 중(REGULAR_SEASON / POSTSEASON)에는 AI와 동일하게 타 구단 코치 빼오기 금지
 * - 동일 보직 영입 또는 수석코치/감독 승격 영입 모두 지원
 * - 영입된 코치는 원 구단에서 제거되고(원 구단은 FA 풀에서 자동 충원) 플레이어 구단에 영구 반영
 */
export function recruitOtherClubCoach(
  career: CareerSave,
  sourceTeamId: TeamId,
  coachId: string,
  params: {
    targetRole: Coach['role'];
    years: number;
    annualSalaryBillion: number;
    signingBonusBillion: number;
    replaceExisting?: boolean;
  }
): { nextCareer: CareerSave; backupSnapshot: CareerSave; buyoutBillion: number } {
  if (!canRecruitOtherClubCoachPhase(career.phase)) {
    throw new Error('정규시즌 및 포스트시즌 중에는 타 구단 코치를 영입할 수 없습니다. 오프시즌에 영입을 진행해 주세요.');
  }

  const teamId = career.playerTeamId;
  if (sourceTeamId === teamId) {
    throw new Error('우리 구단 소속 코치는 타 구단 영입 대상이 아닙니다.');
  }

  const sourceStaff = career.coaches[sourceTeamId] ?? [];
  const target = sourceStaff.find((c) => c.id === coachId);
  if (!target) {
    throw new Error('영입할 타 구단 코치를 찾을 수 없습니다.');
  }
  if (target.role === '감독') {
    throw new Error('타 구단 현직 1군 감독은 계약 중 영입할 수 없습니다. FA 시장에 나온 감독만 영입 가능합니다.');
  }

  const targetRole = params.targetRole;
  const allowedRoles: Coach['role'][] = Array.from(
    new Set<Coach['role']>(
      isFieldPromotableCoachRole(target.role) ? [target.role, '수석코치', '감독'] : [target.role]
    )
  );
  if (!allowedRoles.includes(targetRole)) {
    throw new Error(
      isFieldPromotableCoachRole(target.role)
        ? `${target.role} 코치는 동일 보직 또는 수석코치·감독 승격으로만 영입할 수 있습니다.`
        : `${target.role}는 동일 보직으로만 영입할 수 있습니다.`
    );
  }

  const currentRoleCoach = (career.coaches[teamId] ?? []).find((c) => c.role === targetRole);
  if (currentRoleCoach && !params.replaceExisting) {
    throw new Error(
      `현재 ${targetRole} 보직에 ${currentRoleCoach.name} 코치가 계약 중입니다. 교체 영입을 선택하거나 먼저 계약을 해지하세요.`
    );
  }

  const buyoutBillion = getOtherClubCoachBuyoutBillion(target, targetRole);
  if (
    buyoutBillion > 0 &&
    career.finances.cashBalanceBillion !== null &&
    career.finances.cashBalanceBillion < buyoutBillion
  ) {
    throw new Error(
      `타 구단 코치 영입 합의금(${buyoutBillion.toFixed(1)}억 원)에 필요한 보유 현금이 부족합니다.`
    );
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);

  const roleOrder = (role: Coach['role']) => COACH_ROLES.indexOf(role);

  let nextFa = getAvailableFaCoaches(next);
  const prevRole = target.role;
  const isPromotion =
    targetRole === '감독' || (targetRole === '수석코치' && prevRole !== '수석코치');

  // 1. Remove from source club & backfill vacated role from FA pool
  const nextSourceStaff = (next.coaches[sourceTeamId] ?? []).filter((c) => c.id !== coachId);
  const backfillIdx = nextFa
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => c.role === prevRole && c.id !== target.id)
    .sort((a, b) => b.c.ability - a.c.ability)[0]?.idx;

  if (backfillIdx !== undefined) {
    const [backfill] = nextFa.splice(backfillIdx, 1);
    nextSourceStaff.push({
      ...backfill,
      teamId: sourceTeamId,
      contractYears: Math.max(1, backfill.contractYears || 2),
      confirmed: true,
      isIncumbent: false,
      careerNote: `${KBO_TEAMS[sourceTeamId].shortName} ${prevRole} 보강 선임`,
    });
  }
  nextSourceStaff.sort((a, b) => roleOrder(a.role) - roleOrder(b.role));
  next.coaches[sourceTeamId] = nextSourceStaff;

  // 2. Replace user's existing coach in targetRole (if any) → FA
  let nextTeamCoaches = [...(next.coaches[teamId] ?? [])];
  if (currentRoleCoach) {
    nextTeamCoaches = nextTeamCoaches.filter((c) => c.id !== currentRoleCoach.id);
    if (!nextFa.some((fc) => fc.id === currentRoleCoach.id || fc.name === currentRoleCoach.name)) {
      nextFa.unshift({
        ...currentRoleCoach,
        teamId: 'FA',
        confirmed: false,
        isIncumbent: false,
        isActingManager: false,
        careerNote: `FA · 전 ${KBO_TEAMS[teamId].shortName} ${currentRoleCoach.role}`,
      });
    }
  }

  // 3. Install recruited coach on player's club
  const years = Math.max(1, Math.min(5, Math.round(params.years)));
  const annual = Math.max(0.5, Number(params.annualSalaryBillion));
  const bonus = Math.max(0, Number(params.signingBonusBillion));
  const totalBillion = Number((years * annual + bonus).toFixed(2));
  const nextAbility = isPromotion ? Math.min(92, target.ability + 1) : target.ability;

  const recruitedCoach: Coach = {
    ...target,
    teamId,
    role: targetRole,
    ability: nextAbility,
    contractYears: years,
    annualSalaryBillion: annual,
    signingBonusBillion: bonus,
    totalBillion,
    confirmed: true,
    isIncumbent: false,
    isActingManager: false,
    roleSummary: COACH_ROLE_METADATA[targetRole].duties,
    subRatings: buildCoachSubRatings(targetRole, nextAbility, target.name),
    careerNote: isPromotion
      ? `${KBO_TEAMS[teamId].shortName} ${targetRole} (전 ${KBO_TEAMS[sourceTeamId].shortName} ${prevRole} 승격 영입)`
      : `${KBO_TEAMS[teamId].shortName} ${targetRole} (전 ${KBO_TEAMS[sourceTeamId].shortName} ${prevRole} 영입)`,
  };

  nextTeamCoaches.push(recruitedCoach);
  nextTeamCoaches.sort((a, b) => roleOrder(a.role) - roleOrder(b.role));
  next.coaches[teamId] = nextTeamCoaches;
  next.faCoaches = nextFa;

  // 은퇴 레전드가 타 구단 코치 영입으로 선임/교체된 경우 hiredPostRetirementRole 및 은퇴 진로 추적기 동기화 (중복 선임 차단)
  for (const rp of Object.values(next.players)) {
    if (rp.rosterTier !== '은퇴') continue;
    if (recruitedCoach.id.includes(rp.id) || rp.name === recruitedCoach.name) {
      rp.hiredPostRetirementRole = recruitedCoach.role;
      const retEntry = next.retiredCareerTracker?.find(
        (r) => r.playerId === rp.id || r.playerName === rp.name
      );
      if (retEntry) {
        retEntry.careerPath = '프로야구 코치';
        retEntry.currentAffiliation = KBO_TEAMS[teamId].name;
        retEntry.currentRoleLabel = recruitedCoach.role;
        retEntry.coachId = recruitedCoach.id;
      }
    } else if (
      currentRoleCoach &&
      (currentRoleCoach.id.includes(rp.id) || rp.name === currentRoleCoach.name)
    ) {
      rp.hiredPostRetirementRole = undefined;
    }
  }

  // 4. Financial accounting (buyout cash + contract obligation)
  if (buyoutBillion > 0) {
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number(
        (next.finances.cashBalanceBillion - buyoutBillion).toFixed(2)
      );
      next.finances.krwCashPaidBillion = Number(
        (next.finances.krwCashPaidBillion + buyoutBillion).toFixed(2)
      );
      next.finances.seasonExpenseBillion = Number(
        (next.finances.seasonExpenseBillion + buyoutBillion).toFixed(2)
      );
    } else {
      next.finances.krwUnpaidBillion = Number(
        (next.finances.krwUnpaidBillion + buyoutBillion).toFixed(2)
      );
      next.finances.obligations.push({
        id: `ob-coach-buyout-${recruitedCoach.id}-${Date.now()}`,
        label: `타 구단 코치 영입 이적료 · ${recruitedCoach.role} ${recruitedCoach.name}`,
        currency: 'KRW',
        amount: Number(buyoutBillion.toFixed(2)),
        paidAmount: 0,
      });
    }
    adjustAiClubFinancesInPlace(next, sourceTeamId, buyoutBillion);
  }
  if (bonus > 0) {
    next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + bonus).toFixed(2));
    next.finances.obligations.push({
      id: `ob-coach-recruit-${recruitedCoach.id}-${Date.now()}`,
      label: `타 구단 코치 영입 계약금 · ${recruitedCoach.role} ${recruitedCoach.name} ${years}년 (연 ${annual}억 + 계약금 ${bonus}억)`,
      currency: 'KRW',
      amount: Number(bonus.toFixed(2)),
      paidAmount: 0,
    });
  }

  const today = getCareerCurrentIsoDate(next);
  if (bonus > 0 || buyoutBillion > 0) {
    autoSettleUnpaidObligationsInPlace(next, { dateIso: today, logSummary: false });
  }
  next.transactionLogs.unshift({
    id: `tx-coach-recruit-${Date.now()}`,
    date: today,
    type: '계약',
    teamId,
    summary: `[코치 영입] ${KBO_TEAMS[sourceTeamId].shortName} ${prevRole} ${recruitedCoach.name} → ${KBO_TEAMS[teamId].shortName} ${targetRole} 영입 (${years}년 ${totalBillion.toFixed(1)}억)`,
    detail:
      `${isPromotion ? '승격 영입' : '동일 보직 영입'} · 원 구단 합의금 ${buyoutBillion.toFixed(1)}억 원` +
      (currentRoleCoach ? ` · 기존 ${currentRoleCoach.name} FA 전환` : ''),
  });

  if (!next.newsFeed) next.newsFeed = [];
  next.newsFeed.unshift({
    id: `news-coach-recruit-${Date.now()}-${recruitedCoach.id}`,
    date: today,
    season: next.season,
    category: '이적·계약',
    headline: `[코칭스태프 영입] ${KBO_TEAMS[teamId].shortName}, ${KBO_TEAMS[sourceTeamId].shortName} ${recruitedCoach.name} ${prevRole} ${isPromotion ? `${targetRole} 승격 영입` : '영입 확정'}`,
    body: `${KBO_TEAMS[teamId].name}이(가) 오프시즌 코칭스태프 개편을 통해 ${KBO_TEAMS[sourceTeamId].name} 소속 ${recruitedCoach.name} ${prevRole}를 ${targetRole}(${years}년 총액 ${totalBillion.toFixed(1)}억 원${buyoutBillion > 0 ? `, 원 구단 합의금 ${buyoutBillion.toFixed(1)}억 원` : ''})으로 영입했습니다.`,
    teamId,
    isHighlight: isPromotion,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, buyoutBillion };
}

export const USD_TO_KRW_BILLION_RATE = 1350 / 100_000_000;

export function usdToKrwBillion(usd: number): number {
  return Number((usd * USD_TO_KRW_BILLION_RATE).toFixed(2));
}

export interface ContractDraftItem {
  playerId: string;
  years: number;
  annualSalaryBillion: number;
  signingBonusBillion: number;
  optionType?: '없음' | '구단옵션' | '선수옵션';
  optionYearSalary?: number;
  incentiveTarget?: string;
  incentiveBonusBillion?: number;
}

export interface AiDomesticContractQuote extends ContractDraftItem {
  totalBillion: number;
  rationale: string;
}

/**
 * AI 단장·에이전트 현실적 연봉 산정 (#6, #14, #28):
 * 나이, 능력치, 최근 3년 성적(recent3YrScore), 부상 이력(injuryHistoryCount), 포지션 시장 수요를 반영해
 * 현실적인 KBO 연봉·다년계약·옵션·인센티브 조건을 산출합니다.
 */
export function generateAiDomesticContract(p: Player): AiDomesticContractQuote {
  const recent3 = p.recent3YrScore ?? p.ability;
  const injCount = p.injuryHistoryCount ?? 0;
  const premiumPos = p.position === 'C' || p.position === 'SS' || p.position === 'SP' || p.position === 'CF';
  const posDemandMult = premiumPos ? 1.09 : 1.0;
  const injPenalty = Math.max(0.76, 1 - injCount * 0.06);
  const effectiveScore = p.ability * 0.72 + recent3 * 0.28;

  let years = 1;
  let annual = 0.5;
  let bonus = 0;
  let optionType: '없음' | '구단옵션' | '선수옵션' = '없음';
  let optionYearSalary: number | undefined;
  let incentiveTarget: string | undefined;
  let incentiveBonusBillion = 0;
  let rationale = '2군 육성·최저연봉 기준 산정';

  if (effectiveScore >= 85) {
    years = p.age >= 38 ? 1 : p.age >= 35 ? 2 : 4;
    annual = Number(((10.5 + (effectiveScore - 85) * 1.45) * posDemandMult * injPenalty).toFixed(1));
    bonus = Number((years >= 3 ? annual * 0.85 : annual * 0.4).toFixed(1));
    optionType = p.age <= 31 ? '선수옵션' : '구단옵션';
    optionYearSalary = Number((annual * 0.92).toFixed(1));
    incentiveTarget = p.role === '타자' ? '시즌 20홈런 또는 80타점' : '시즌 12승 또는 150이닝';
    incentiveBonusBillion = 1.5;
    rationale = `리그 S티어 주축 (${premiumPos ? '핵심 포지션 프리미엄' : '간판 스타'}${injCount > 0 ? ` · 부상이력 ${injCount}회 반영` : ''})`;
  } else if (effectiveScore >= 80) {
    years = p.age >= 35 ? 1 : 3;
    annual = Number(((5.0 + (effectiveScore - 80) * 0.92) * posDemandMult * injPenalty).toFixed(1));
    bonus = Number((years >= 2 ? annual * 0.42 : 0.4).toFixed(1));
    optionType = '구단옵션';
    optionYearSalary = Number((annual * 0.9).toFixed(1));
    incentiveTarget = p.role === '타자' ? '시즌 12홈런 또는 120안타' : '시즌 10승 또는 15홀드/세이브';
    incentiveBonusBillion = 0.8;
    rationale = `구단 핵심 주전 A티어 · 최근 3년 지표(${Math.round(recent3)}) 반영`;
  } else if (effectiveScore >= 74) {
    years = p.age >= 34 ? 1 : 2;
    annual = Number(((2.0 + (effectiveScore - 74) * 0.44) * posDemandMult * injPenalty).toFixed(1));
    bonus = Number((years >= 2 ? 0.4 : 0).toFixed(1));
    incentiveTarget = p.role === '타자' ? '시즌 100안타 이상' : '시즌 8승 또는 45경기 등판';
    incentiveBonusBillion = 0.4;
    rationale = `1군 레귤러 주전급 · 포지션 시장가 반영`;
  } else if (effectiveScore >= 68) {
    years = 1;
    annual = Number(((0.85 + (effectiveScore - 68) * 0.18) * injPenalty).toFixed(1));
    bonus = 0;
    rationale = '1군 백업·불펜 전력 · 단년 계약 산정';
  } else {
    years = 1;
    annual = Number(Math.max(0.32, 0.32 + Math.max(0, effectiveScore - 58) * 0.05).toFixed(2));
    bonus = 0;
    rationale = '유망주·2군 육성 자원 · KBO 최저연봉 기준 산정';
  }

  // Young pre-FA players cost less than veterans with same OVR
  if (p.serviceYears <= 3 && effectiveScore < 84) {
    years = 1;
    annual = Number(Math.max(0.35, annual * 0.56).toFixed(2));
    bonus = 0;
    optionType = '없음';
    optionYearSalary = undefined;
    rationale = `저연차(${p.serviceYears}년차) 보류선수 연봉 산정`;
  }

  // 예상치 못한 스타 각성/상승세 활약에 따른 연봉 요구액 가산 반영
  const breakoutSalaryBoost = getBreakoutSalaryDemandBoostPct(p);
  if (breakoutSalaryBoost > 0) {
    annual = Number((annual * (1 + breakoutSalaryBoost)).toFixed(2));
    if (bonus > 0) {
      bonus = Number((bonus * (1 + breakoutSalaryBoost * 0.7)).toFixed(2));
    }
    const pctLabel = Math.round(breakoutSalaryBoost * 100);
    const trackLabel = p.unexpectedBreakout?.track === '장기각성' ? '각성 활약 프리미엄' : '상승세 프리미엄';
    rationale = `${rationale} · ${trackLabel} +${pctLabel}%`;
  }

  const totalBillion = Number((years * annual + bonus).toFixed(2));
  return {
    playerId: p.id,
    years,
    annualSalaryBillion: annual,
    signingBonusBillion: bonus,
    optionType,
    optionYearSalary,
    incentiveTarget,
    incentiveBonusBillion: incentiveBonusBillion > 0 ? incentiveBonusBillion : undefined,
    totalBillion,
    rationale,
  };
}

export function approveBatchContracts(
  career: CareerSave,
  items: ContractDraftItem[]
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (items.length === 0) {
    throw new Error('체결할 선수가 선택되지 않았습니다.');
  }

  const validItems = items.filter((item) => {
    const p = career.players[item.playerId];
    return Boolean(
      p &&
        p.teamId === career.playerTeamId &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보' &&
        !isMilitaryServing(p.militaryStatus)
    );
  });
  if (validItems.length === 0) {
    throw new Error('체결할 유효한 소속 선수가 없습니다.');
  }

  const totalUpfrontKrw = Number(
    validItems
      .reduce((sum, item) => sum + Math.max(0, item.signingBonusBillion || 0), 0)
      .toFixed(2)
  );

  // 보유자금이 편성된 상태에서는 즉시 지급되는 계약금 총액 기준으로 보유자금 충족 여부 검사 (#5)
  // (연봉은 정규시즌 중 월별 분할 지급되며, 샐러리캡 상한 초과만을 이유로는 자동 취소하지 않음)
  if (
    career.finances.cashBalanceBillion !== null &&
    totalUpfrontKrw > 0 &&
    totalUpfrontKrw > career.finances.cashBalanceBillion
  ) {
    throw new Error(
      `보유 자금(${career.finances.cashBalanceBillion.toFixed(2)}억 원)이 부족하여 계약을 체결할 수 없습니다. (즉시 필요 계약금: ${totalUpfrontKrw.toFixed(2)}억 원)`
    );
  }

  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (next) => {
    ensureFranchiseState(next);
    ensureCompetitiveBalanceState(next);

    let addedKrw = 0;
    const names: string[] = [];
    const payFromCash = next.finances.cashBalanceBillion !== null;

    for (const item of validItems) {
      const p = next.players[item.playerId];
      if (!p || p.teamId !== next.playerTeamId) continue;
      const startSeason = getFaMarketCycleSeason(next);
      const minSal = getKboMinSalaryBillion(startSeason);
      if (p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= startSeason) {
        throw new Error(
          `${p.name} 선수는 이미 ${p.contract.pendingExtension.startSeason}~${p.contract.pendingExtension.endSeason}시즌 비FA 다년계약이 확정되어 있습니다.`
        );
      }
      if (!Number.isFinite(item.years) || !Number.isInteger(item.years) || item.years < 1 || item.years > 15) {
        throw new Error(`${p.name} 계약 기간은 1~15년 사이의 정수여야 합니다.`);
      }
      if (!Number.isFinite(item.annualSalaryBillion) || item.annualSalaryBillion < minSal) {
        throw new Error(`${p.name} 계약 연봉은 KBO 최저 연봉(${minSal.toFixed(2)}억 원) 이상이어야 합니다.`);
      }
      if (!Number.isFinite(item.signingBonusBillion) || item.signingBonusBillion < 0) {
        throw new Error(`${p.name} 계약금은 0억 원 이상이어야 합니다.`);
      }

      const total = Number((item.years * item.annualSalaryBillion + item.signingBonusBillion).toFixed(2));
      const endSeason = startSeason + item.years - 1;
      const spanLabel = startSeason === endSeason ? `${startSeason}` : `${startSeason}~${endSeason}`;
      p.contract = {
        status: '확정',
        currency: 'KRW',
        years: item.years,
        yearsRemaining: item.years,
        startSeason,
        endSeason,
        annualSalary: item.annualSalaryBillion,
        signingBonus: item.signingBonusBillion,
        totalValue: total,
        optionType: item.optionType ?? '없음',
        optionYearSalary: item.optionYearSalary,
        incentiveTarget: item.incentiveTarget,
        incentiveBonusBillion: item.incentiveBonusBillion,
        incentivePaid: false,
        optionBonusPaidBillion: 0,
        note: `${spanLabel} (${item.years}년 총액 ${total.toFixed(2)}억${item.optionType && item.optionType !== '없음' ? ` · ${item.optionType}` : ''})`,
      };
      p.morale = '만족';
      p.salaryNegotiationStatus = '협상완료';
      p.demandedSalaryBillion = undefined;

      // 이중지급 방지: 체결 시점 현금 지출은 계약금(signingBonus)만 즉시 집행, 연봉은 시즌 월별 분할 급여로 1회 지급
      const signingBonusNow = Number(Math.max(0, item.signingBonusBillion || 0).toFixed(2));
      addedKrw += signingBonusNow;
      names.push(`${p.name}(${spanLabel} · 총 ${total.toFixed(2)}억 / 계약금 ${signingBonusNow.toFixed(2)}억)`);

      if (signingBonusNow > 0) {
        next.finances.obligations.push({
          id: `ob-contract-bonus-${p.id}-${Date.now()}`,
          label: `${p.name} ${spanLabel} 계약금 (${item.years}년 총 ${total.toFixed(2)}억 · 연봉 월별 자동정산)`,
          currency: 'KRW',
          amount: signingBonusNow,
          paidAmount: payFromCash && next.finances.cashBalanceBillion !== null ? signingBonusNow : 0,
        });
      }
    }

    addedKrw = Number(addedKrw.toFixed(2));

    // 실제 현재 보유 자금이 적자(< 0)일 때만 대형 지출 제한 적용 (흑자 회복 시 잔존 플래그 자동 해제)
    if (next.finances.cashBalanceBillion === null || next.finances.cashBalanceBillion >= 0) {
      next.finances.spendingFrozenReason = null;
      next.finances.cumulativeDeficitBillion = 0;
    } else if (next.finances.spendingFrozenReason && addedKrw > 3.0) {
      throw new Error(
        `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한 (계약금 3억 초과 체결 불가)`
      );
    }

    if (payFromCash && next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - addedKrw).toFixed(2));
      next.finances.krwCashPaidBillion = Number((next.finances.krwCashPaidBillion + addedKrw).toFixed(2));
      next.finances.signingBonusPaidBillion = Number(((next.finances.signingBonusPaidBillion ?? 0) + addedKrw).toFixed(2));
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + addedKrw).toFixed(2));
    } else {
      next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + addedKrw).toFixed(2));
    }

    const today = getCurrentCareerDate(next).isoDate;
    autoSettleUnpaidObligationsInPlace(next, { dateIso: today, logSummary: false });
    next.transactionLogs.unshift({
      id: `tx-contracts-${Date.now()}`,
      date: today,
      type: '계약',
      teamId: next.playerTeamId,
      summary: `국내 선수 ${validItems.length}명 계약 체결: ${names.join(', ')}`,
      detail: payFromCash
        ? `계약금 ${addedKrw.toFixed(2)}억 원 즉시 집행 (연봉은 시즌 월별 분할 지급 · 이중지급 방지 · 잔액 ${next.finances.cashBalanceBillion?.toFixed(2)}억 원)`
        : `계약금 미지급 의무 +${addedKrw.toFixed(2)}억 원 추가`,
    });

    if (addedKrw >= 5) {
      pushNews(next, {
        date: today,
        category: '이적·계약',
        headline: `[계약] ${KBO_TEAMS[next.playerTeamId].shortName}, ${names.slice(0, 2).join('·')} 등 ${validItems.length}명 총 ${addedKrw.toFixed(1)}억 체결`,
        body: `구단이 핵심 전력 유지를 위해 국내 선수 계약을 확정했습니다.`,
        teamId: next.playerTeamId,
      });
    }

    next.version = bumpVersion(next.version);
    next.updatedAt = new Date().toISOString();
  });

  return { nextCareer, backupSnapshot };
}

function resolveDomesticTargetSeason(career: CareerSave): number {
  if (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season) {
    return career.season;
  }
  if (career.phase === 'OFFSEASON' || career.phase === 'POSTSEASON') {
    return career.season + 1;
  }
  return career.season;
}

function resolveDomesticEffectiveEndSeason(p: Player): number {
  const contractYrs = Math.max(1, p.contract.years ?? 1);
  return Math.max(
    p.contract.endSeason ?? 0,
    p.contract.pendingExtension?.endSeason ?? 0,
    typeof p.contract.startSeason === 'number' && p.contract.startSeason > 0
      ? p.contract.startSeason + contractYrs - 1
      : 0,
    typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason > 0
      ? p.signedAsFaSeason + contractYrs - 1
      : 0
  );
}

/**
 * 오프시즌(겨울) 보류선수 단년 연봉 재계약 견적 산출 (1년 · 계약금 0원 · FA 다년계약과 명확히 분리)
 */
export function quoteWinterDomesticSalaryRenewal(
  career: CareerSave,
  p: Player
): AiDomesticContractQuote {
  const targetSeason = resolveDomesticTargetSeason(career);
  const minSal = getKboMinSalaryBillion(targetSeason);
  const rawDemand = p.demandedSalaryBillion ?? computePlayerSalaryDemand(p);
  const annual = Number(Math.max(minSal, rawDemand).toFixed(2));
  return {
    playerId: p.id,
    years: 1,
    annualSalaryBillion: annual,
    signingBonusBillion: 0,
    totalBillion: annual,
    optionType: '없음',
    optionYearSalary: undefined,
    incentiveTarget: undefined,
    incentiveBonusBillion: 0,
    rationale: `${targetSeason}시즌 보류선수 단년 연봉 재계약 (계약금 없음)`,
  };
}

/**
 * 오프시즌(겨울) 단년 연봉 재계약 대상 국내 선수 1명 재계약 체결 (이미 확정된 단년/다년 선수 중복 체결 차단)
 */
export function renewWinterDomesticSingleYearSalary(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const p = career.players[playerId];
  if (!p || p.teamId !== career.playerTeamId) {
    throw new Error('연봉 재계약할 소속 선수를 찾을 수 없습니다.');
  }
  if (p.category !== '국내') {
    throw new Error('외국인·아시아쿼터 선수는 외국인 계약 탭에서 진행하세요.');
  }
  if (p.rosterTier === 'FA' || p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') {
    throw new Error(`${p.name} 선수는 현재 ${p.rosterTier} 상태라 보류선수 단년 재계약 대상이 아닙니다.`);
  }
  const targetSeason = resolveDomesticTargetSeason(career);
  const effEnd = resolveDomesticEffectiveEndSeason(p);
  const hasCoveredPendingExt = Boolean(
    p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= targetSeason
  );
  if ((p.contract.status === '확정' && effEnd >= targetSeason) || hasCoveredPendingExt) {
    const coveredEnd = Math.max(effEnd, p.contract.pendingExtension?.endSeason ?? 0);
    throw new Error(`${p.name} 선수는 이미 ${coveredEnd}시즌까지 계약(또는 비FA 다년계약)이 확정되어 있습니다.`);
  }
  const quote = quoteWinterDomesticSalaryRenewal(career, p);
  return approveBatchContracts(career, [quote]);
}

/**
 * 오프시즌(겨울) 미타결 국내 단년 연봉 재계약 대상자를 1년 단년 연봉(계약금 없음)으로 일괄 재계약합니다.
 */
export function autoRenewWinterPendingDomesticSalaries(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const targetSeason = resolveDomesticTargetSeason(career);
  const pending = Object.values(career.players)
    .filter((p) => {
      if (
        p.teamId !== career.playerTeamId ||
        p.category !== '국내' ||
        isMilitaryServing(p.militaryStatus) ||
        p.rosterTier === 'FA' ||
        p.rosterTier === '은퇴' ||
        p.rosterTier === '해외이적' ||
        p.rosterTier === '제외후보'
      ) {
        return false;
      }
      const effEnd = resolveDomesticEffectiveEndSeason(p);
      if (p.contract.status === '확정' && effEnd >= targetSeason) {
        return false;
      }
      if (p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= targetSeason) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.ability - a.ability);

  if (pending.length === 0) {
    throw new Error(`${targetSeason}시즌 단년 연봉 재계약이 필요한 국내 선수가 없습니다.`);
  }
  const quotes = pending.map((p) => quoteWinterDomesticSalaryRenewal(career, p));
  return approveBatchContracts(career, quotes);
}

/**
 * AI가 산정한 계약 조건으로 국내 선수 1명을 원클릭 계약 체결합니다.
 * - 오프시즌(겨울) 보류선수 단년 재계약은 자동으로 단년 연봉 재계약(계약금 없음) 경로를 사용합니다.
 */
export function signDomesticContractOneClick(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const p = career.players[playerId];
  if (!p || p.teamId !== career.playerTeamId) {
    throw new Error('계약할 소속 선수를 찾을 수 없습니다.');
  }
  if (p.category !== '국내') {
    throw new Error('외국인·아시아쿼터 선수는 외국인 계약 탭에서 진행하세요.');
  }
  if (career.phase === 'OFFSEASON') {
    return renewWinterDomesticSingleYearSalary(career, playerId);
  }
  if (p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= career.season) {
    throw new Error(
      `${p.name} 선수는 이미 ${p.contract.pendingExtension.startSeason}~${p.contract.pendingExtension.endSeason}시즌 비FA 다년계약이 확정되어 있습니다.`
    );
  }
  const rawQuote = generateAiDomesticContract(p);
  const minSal = getKboMinSalaryBillion(getFaMarketCycleSeason(career));
  const clampedAnnual = Number(Math.max(minSal, rawQuote.annualSalaryBillion).toFixed(2));
  const quote =
    clampedAnnual === rawQuote.annualSalaryBillion
      ? rawQuote
      : {
          ...rawQuote,
          annualSalaryBillion: clampedAnnual,
          totalBillion: Number(
            (clampedAnnual * rawQuote.years + rawQuote.signingBonusBillion).toFixed(2)
          ),
        };
  return approveBatchContracts(career, [quote]);
}

/**
 * 보유 자금 한도 내에서 미확정/만료 국내 선수를 AI 우선순위(능력치 순)로 일괄 체결합니다.
 * - 오프시즌(겨울)에는 단년 연봉 재계약 대상자를 1년 단년 연봉으로 일괄 재계약합니다.
 */
export function autoSignAiPendingDomesticContracts(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (career.phase === 'OFFSEASON') {
    return autoRenewWinterPendingDomesticSalaries(career);
  }
  const pending = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === career.playerTeamId &&
        p.category === '국내' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보' &&
        !isMilitaryServing(p.militaryStatus) &&
        !(p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= career.season) &&
        (p.contract.status === '미확인' || p.contract.status === '만료')
    )
    .sort((a, b) => b.ability - a.ability);

  if (pending.length === 0) {
    throw new Error('계약이 필요한 미확정·만료 국내 선수가 없습니다.');
  }

  const minSal = getKboMinSalaryBillion(getFaMarketCycleSeason(career));
  let budgetLeft = career.finances.cashBalanceBillion;
  const chosen: ContractDraftItem[] = [];

  for (const p of pending) {
    const q = generateAiDomesticContract(p);
    if (q.annualSalaryBillion < minSal) {
      q.annualSalaryBillion = minSal;
      q.totalBillion = Number((q.years * q.annualSalaryBillion + q.signingBonusBillion).toFixed(2));
    }
    const upfrontBonus = Number(Math.max(0, q.signingBonusBillion || 0).toFixed(2));
    if (budgetLeft !== null) {
      if (upfrontBonus <= budgetLeft) {
        chosen.push(q);
        budgetLeft = Number((budgetLeft - upfrontBonus).toFixed(2));
      }
    } else {
      chosen.push(q);
    }
  }

  if (chosen.length === 0) {
    throw new Error('현재 보유 자금으로 체결 가능한 미계약 국내 선수가 없습니다. 자금을 확보하세요.');
  }
  return approveBatchContracts(career, chosen);
}

export function getForeignSlotCounts(career: CareerSave, teamId: TeamId): {
  regularCount: number;
  asianCount: number;
  regularPlayers: Player[];
  asianPlayers: Player[];
  rehabForeignPlayers: Player[];
  tempForeignPlayers: Player[];
} {
  const allTeamForeign = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      (p.category === '외국인' || p.category === '아시아쿼터')
  );
  // 6주 부상 대체 외인이 투입되어 재활 명단('대기')에 등재된 원소속 외인은 현역 슬롯에서 제외
  const rehabForeignPlayers = allTeamForeign.filter(
    (p) => Boolean(p.rehabReplacedByPlayerId) && p.rosterTier === '대기'
  );
  const activeForeign = allTeamForeign.filter(
    (p) => !(Boolean(p.rehabReplacedByPlayerId) && p.rosterTier === '대기')
  );
  const regularPlayers = activeForeign.filter((p) => p.category === '외국인');
  const asianPlayers = activeForeign.filter((p) => p.category === '아시아쿼터');
  const tempForeignPlayers = regularPlayers.filter((p) => Boolean(p.tempForeignReplacement));
  return {
    regularCount: regularPlayers.length,
    asianCount: asianPlayers.length,
    regularPlayers,
    asianPlayers,
    rehabForeignPlayers,
    tempForeignPlayers,
  };
}

/** MLB·NPB 진출 선수가 아직 해외 계약 기간 중인지 (진출 기록 없으면 계약 중으로 간주) */
export function isUnderActiveOverseasContract(career: CareerSave, p: Player): boolean {
  if (p.rosterTier !== '해외이적') return false;
  const norm = p.name.replace(/\s+/g, '');
  const rec = (career.mlbExports ?? [])
    .filter((e) => e.id.endsWith(p.id) || e.playerName.replace(/\s+/g, '') === norm)
    .sort((a, b) => b.seasonExported - a.seasonExported)[0];
  if (!rec) return true;
  // seasonExported = 해외 첫 시즌 · 비시즌(롤오버 전) 영입은 다음 시즌 기준으로 판단
  const targetSeason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
      ? career.season + 1
      : career.season;
  return targetSeason < rec.seasonExported + Math.max(1, rec.contractYears ?? 1);
}

export function getForeignScoutMarket(career: CareerSave): VirtualForeignPoolItem[] {
  // 전 구단(10개 구단) 현역 등록 외국인·아시아쿼터·국내 선수 모두 제외 (한화 소속 왕옌창 등 타 구단 중복 영입 방지)
  // MLB·NPB로 진출해 해외 계약 기간 중인 선수(예: 시즌 후 MLB 진출한 왕옌창)도 시장에서 제외
  const leagueActiveNames = new Set(
    Object.values(career.players)
      .filter(
        (p) =>
          p.rosterTier !== '제외후보' &&
          p.rosterTier !== '은퇴' &&
          (p.rosterTier !== '해외이적' || isUnderActiveOverseasContract(career, p))
      )
      .map((p) => p.name.replace(/\s+/g, ''))
  );

  const activeUsedPortraits = collectUsedVirtualPortraitUrls(career.players);
  const virtualList: VirtualForeignPoolItem[] =
    career.virtualForeignMarket && career.virtualForeignMarket.length > 0
      ? career.virtualForeignMarket.map((c) => {
          if (!c.isVirtual) return c;
          const norm = normalizeVirtualPortraitPath(c.portraitUrl);
          const natKey = normalizeVirtualPortraitNationality(c.nationality, c.category);
          const natPool = VIRTUAL_FOREIGN_PORTRAIT_POOLS[natKey];
          if (norm && natPool.includes(norm) && !activeUsedPortraits.has(norm)) {
            activeUsedPortraits.add(norm);
            return c;
          }
          const portraitUrl = allocateUniqueVirtualForeignPortraitUrl(
            c.nationality,
            c.category,
            activeUsedPortraits,
            `${c.id}::${c.name}`
          );
          return { ...c, portraitUrl };
        })
      : generateVirtualForeignMarket(career.season, career.seed, activeUsedPortraits);

  const realList: VirtualForeignPoolItem[] = FOREIGN_SCOUT_POOL.map((f) => ({
    ...f,
    nationality: f.nationality ?? (f.category === '아시아쿼터' ? '아시아' : '해외'),
    isVirtual: false,
  }));

  const excludedScoutIds = new Set(['scout-wang']);
  const excludedScoutNames = new Set(['왕옌창', '왕옌청']);
  const seen = new Set<string>();
  const merged: VirtualForeignPoolItem[] = [];
  for (const item of [...virtualList, ...realList]) {
    const norm = item.name.replace(/\s+/g, '');
    if (
      excludedScoutIds.has(item.id) ||
      excludedScoutNames.has(norm) ||
      leagueActiveNames.has(norm) ||
      seen.has(norm)
    ) {
      continue;
    }
    seen.add(norm);
    const resolvedHand = resolveForeignCandidateHandedness(item);
    merged.push({
      ...item,
      throws: resolvedHand.throws,
      bats: resolvedHand.bats,
    });
  }
  return merged;
}

export function getForeignMarketRefreshStatus(career: CareerSave): {
  used: number;
  max: number;
  remaining: number;
  seasonKey: string;
} {
  const diff = DIFFICULTY_CONFIG[career.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움'];
  const max = diff.maxForeignMarketRefreshesPerSeason;
  const cycleSeason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
      ? career.season + 1
      : career.season;
  const seasonKey = `${cycleSeason}`;
  const used = career.foreignMarketRefreshesUsedBySeason?.[seasonKey] ?? 0;
  return {
    used,
    max,
    remaining: Math.max(0, max - used),
    seasonKey,
  };
}

export function refreshVirtualForeignMarket(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const refreshStatus = getForeignMarketRefreshStatus(career);
  if (refreshStatus.remaining <= 0) {
    const diffLabel = (DIFFICULTY_CONFIG[career.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움']).label;
    throw new Error(
      `[${diffLabel} 난이도 규정] ${refreshStatus.seasonKey}시즌 해외 스카우트 마켓 새로고침 한도(${refreshStatus.max}회)를 모두 사용했습니다.`
    );
  }
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const nextSeed = (next.rngState + Date.now()) % 1_000_000;
  next.virtualForeignMarket = generateVirtualForeignMarket(
    next.season,
    nextSeed,
    collectUsedVirtualPortraitUrls(next.players)
  );
  next.foreignMarketRefreshesUsedBySeason = {
    ...(next.foreignMarketRefreshesUsedBySeason ?? {}),
    [refreshStatus.seasonKey]: refreshStatus.used + 1,
  };
  next.rngState = nextSeed;
  next.transactionLogs.unshift({
    id: `tx-for-refresh-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '엔트리',
    teamId: next.playerTeamId,
    summary: `해외 스카우트 마켓 갱신 완료 (${refreshStatus.used + 1}/${refreshStatus.max}회 사용 · 후보 ${next.virtualForeignMarket.length}명 리포트 접수)`,
  });
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function releaseForeignPlayer(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const target = career.players[playerId];
  if (!target || target.teamId !== career.playerTeamId) {
    throw new Error('계약 해지할 소속 외국인 선수를 찾을 수 없습니다.');
  }
  if (target.category === '국내') {
    throw new Error('외국인·아시아쿼터 선수만 외국인 계약 해지(웨이버 공시)가 가능합니다.');
  }
  if (target.rosterTier === '제외후보' || target.rosterTier === '은퇴' || target.rosterTier === '해외이적') {
    throw new Error('이미 방출/제외 처리된 선수입니다.');
  }
  if (target.tempForeignReplacement) {
    throw new Error(
      `${target.name} 선수는 6주 부상 대체 외국인 선수입니다. [원소속 복귀] 또는 [정식 전환] 버튼으로 처리해 주세요.`
    );
  }
  if (target.rehabReplacedByPlayerId) {
    throw new Error(
      `${target.name} 선수는 현재 6주 부상 대체 외인이 투입되어 재활 명단에 등록 중입니다. 대체 외인 운용 패널에서 [정식 전환] 또는 [원소속 복귀]를 먼저 처리하세요.`
    );
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const teamId = next.playerTeamId;
  const p = next.players[playerId];
  const t = next.teams[teamId];

  const wasInLineup = t.lineupOrder.includes(playerId);
  const releaseDateIso = getCurrentCareerDate(next).isoDate;
  const isInSeason = next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON';
  const isOffseasonOrExpired =
    !isInSeason ||
    p.contract.status === '만료' ||
    (p.contract.yearsRemaining ?? 0) <= 0;
  const remainingKrw = isOffseasonOrExpired
    ? 0
    : p.contract.currency === 'USD'
    ? usdToKrwBillion(p.contract.annualSalary || 0)
    : p.contract.annualSalary || 0;
  if (remainingKrw > 0) {
    next.finances.deadMoneyEntries = next.finances.deadMoneyEntries ?? [];
    next.finances.deadMoneyEntries.push({
      id: `dm-for-${Date.now()}-${p.id}`,
      playerId: p.id,
      playerName: p.name,
      teamId,
      releasedDate: releaseDateIso,
      releasedSeason: next.season,
      currency: p.contract.currency,
      annualObligationBillion: Number(remainingKrw.toFixed(2)),
      remainingSeasons: 1,
      totalRemainingBillion: Number(remainingKrw.toFixed(2)),
      reason: `${p.category} 중도 계약 해지 잔여 보장 연봉`,
    });
  }

  // [공식 KBO 규정] 시즌 중(정규시즌·포스트시즌)에는 계약 상태/잔여연수와 무관하게
  // 기존 외국인·아시아쿼터 계약 해지(웨이버 공시)도 시즌 교체 횟수(최대 2회)에 엄격 포함!
  if (isInSeason) {
    const repKey = `${next.season}-${teamId}`;
    next.foreignReplacementsUsedByTeam = next.foreignReplacementsUsedByTeam ?? {};
    const repCounter = next.foreignReplacementsUsedByTeam[repKey] ?? { regular: 0, injury: 0, asiaRegular: 0 };
    const isSixWeekInjury = Boolean(p.injury && p.injury.daysRemaining >= 42);
    if (p.category === '외국인') {
      if (!isSixWeekInjury && repCounter.regular >= 2) {
        throw new Error(
          `[공식 KBO 규정] 시즌 중 일반 외국인 교체/계약 해지는 구단당 최대 2회까지 가능합니다 (이미 ${repCounter.regular}/2회 소진). 6주 이상 장기 부상 외국인에 한해 부상 대체 영입이 가능합니다.`
        );
      }
      if (isSixWeekInjury) repCounter.injury += 1;
      else repCounter.regular += 1;
      next.foreignReplacementsUsedByTeam[repKey] = repCounter;
    } else if (p.category === '아시아쿼터') {
      const asiaUsed = repCounter.asiaRegular ?? 0;
      if (!isSixWeekInjury && asiaUsed >= 2) {
        throw new Error(
          `[공식 KBO 규정] 시즌 중 아시아쿼터 교체/계약 해지는 최대 2회까지 가능합니다 (이미 ${asiaUsed}/2회 소진).`
        );
      }
      if (isSixWeekInjury) repCounter.injury += 1;
      else repCounter.asiaRegular = asiaUsed + 1;
      next.foreignReplacementsUsedByTeam[repKey] = repCounter;
    }
  }

  p.formerTeamId = teamId;
  p.rosterTier = '제외후보';
  p.gameDayActive = false;
  p.uniformNumber = undefined;
  p.contract = {
    ...p.contract,
    status: '만료',
    yearsRemaining: 0,
    note: isOffseasonOrExpired
      ? `${next.season} 시즌 종료 계약 해지 (재계약 포기 · 데드머니 없음)`
      : `${next.season} 시즌 계약 해지 (웨이버 공시 · 잔여 보장 데드머니 ${remainingKrw.toFixed(2)}억 유지)`,
  };
  detachDepartedPlayerFromClubInPlace(next, p, teamId);
  resetPlayerDissatisfactionOnTransferInPlace(next, p, '방출');

  if (wasInLineup && t.lineupOrder.length < 9) {
    reconcileTeamLineupPositionsInPlace(next, teamId);
  }

  next.transactionLogs.unshift({
    id: `tx-for-release-${Date.now()}`,
    date: releaseDateIso,
    type: '계약',
    teamId,
    summary: isOffseasonOrExpired
      ? `외국인 계약 해지(재계약 포기): ${p.name} [${p.category}]`
      : `외국인 계약 해지(웨이버 공시): ${p.name} [${p.category}]`,
    detail: isOffseasonOrExpired
      ? `${p.category} 보유 슬롯 1자리 확보 · 오프시즌/만료 계약 해지로 잔여 데드머니 0억`
      : `${p.category} 보유 슬롯 1자리 확보 · 방출 잔여 보장액 ${remainingKrw.toFixed(2)}억 원은 데드머니 장부에 유지됩니다.`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function signForeignCandidate(
  career: CareerSave,
  candidate: ForeignScoutCandidate | VirtualForeignPoolItem,
  replacePlayerId?: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (next) => {
    const teamId = next.playerTeamId;

    // 타 KBO 구단 소속 현역 선수(예: 한화 소속 왕옌창) 중복 영입 차단
    const normCandName = candidate.name.replace(/\s+/g, '');
    const activeHolder = Object.values(next.players).find(
      (p) =>
        p.name.replace(/\s+/g, '') === normCandName &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적'
    );
    const overseasHolder = Object.values(next.players).find(
      (p) =>
        p.name.replace(/\s+/g, '') === normCandName &&
        p.rosterTier === '해외이적' &&
        isUnderActiveOverseasContract(next, p)
    );
    if (overseasHolder) {
      throw new Error(
        `${candidate.name} 선수는 현재 해외 리그(APB·JPB)와 계약 중이므로 영입할 수 없습니다.`
      );
    }
    if (activeHolder) {
      throw new Error(
        `${candidate.name} 선수는 현재 ${KBO_TEAMS[activeHolder.teamId].name} 소속 현역 선수이므로 해외 스카우트 시장에서 영입할 수 없습니다.`
      );
    }

    if (candidate.category === '아시아쿼터' && candidate.suggestedTotalUsd > 200000) {
      throw new Error('[공식 KBO 규정] 아시아쿼터 신규 계약 상한은 $200,000 이하입니다.');
    }
    if (candidate.category === '외국인' && candidate.suggestedTotalUsd > 1000000) {
      throw new Error('[공식 KBO 규정] 신규 외국인 선수 계약 상한은 $1,000,000 이하입니다.');
    }

    const foreignDateIso = getCurrentCareerDate(next).isoDate;
    const bonusKrwBillion = usdToKrwBillion(candidate.suggestedSigningBonusUsd);
    const totalKrwBillion = usdToKrwBillion(candidate.suggestedTotalUsd);
    const payFromCash = next.finances.cashBalanceBillion !== null;
    if (next.finances.cashBalanceBillion === null || next.finances.cashBalanceBillion >= 0) {
      next.finances.spendingFrozenReason = null;
      next.finances.cumulativeDeficitBillion = 0;
    } else if (next.finances.spendingFrozenReason && totalKrwBillion > 3.0) {
      throw new Error(
        `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한 (신규 고액 외국인 영입 제한)`
      );
    }
    if (
      payFromCash &&
      next.finances.cashBalanceBillion !== null &&
      bonusKrwBillion > 0 &&
      bonusKrwBillion > next.finances.cashBalanceBillion
    ) {
      throw new Error(
        `보유 자금(${next.finances.cashBalanceBillion.toFixed(2)}억 원)이 부족하여 외국인 계약금(${bonusKrwBillion.toFixed(2)}억 원)을 집행할 수 없습니다.`
      );
    }

    // 연도 전환 전 오프시즌(11~12월) 영입은 차기 시즌(season+1) 계약, 연도 전환 후 겨울 오프시즌·정규시즌은 당해 시즌(season) 계약
    const isOffseasonPhase = next.phase === 'OFFSEASON';
    const isInSeason = next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON';
    const isPreRolloverOffseason =
      isOffseasonPhase && next.offseasonRolledOverSeason !== next.season;
    const contractSeason = isPreRolloverOffseason ? next.season + 1 : next.season;

    // KBO 공식 외국인 교체 횟수 규정 검사 (정규시즌·포스트시즌 일반 교체 최대 2회 · 오프시즌/개막 전 온보딩 교체는 횟수 제한 및 데드머니 제외)
    const repKey = `${next.season}-${teamId}`;
    next.foreignReplacementsUsedByTeam = next.foreignReplacementsUsedByTeam ?? {};
    const repCounter = next.foreignReplacementsUsedByTeam[repKey] ?? { regular: 0, injury: 0 };

    if (replacePlayerId) {
      const oldP = next.players[replacePlayerId];
      if (!oldP || oldP.teamId !== teamId) {
        throw new Error('교체 대상 외국인 선수를 찾을 수 없습니다.');
      }
      if (oldP.rosterTier === '제외후보' || oldP.rosterTier === '은퇴' || oldP.rosterTier === '해외이적') {
        throw new Error(`${oldP.name} 선수는 이미 방출/제외 처리된 선수입니다.`);
      }
      if (oldP.category !== candidate.category) {
        throw new Error(
          `교체 대상(${oldP.name} · ${oldP.category})과 영입 후보(${candidate.name} · ${candidate.category})의 외국인 구분이 일치하지 않습니다.`
        );
      }
      if (oldP.tempForeignReplacement || oldP.rehabReplacedByPlayerId) {
        throw new Error(
          `${oldP.name} 선수는 현재 6주 부상 대체 외인 제도가 적용 중입니다. 대체 외인 운용 패널에서 [원소속 복귀] 또는 [정식 전환]으로 처리해 주세요.`
        );
      }
      const isSixWeekInjuryReplacement = Boolean(oldP.injury && oldP.injury.daysRemaining >= 42);
      if (
        isInSeason &&
        oldP.category === '외국인' &&
        !isSixWeekInjuryReplacement &&
        repCounter.regular >= 2
      ) {
        throw new Error('[공식 KBO 규정] 정규시즌 일반 외국인 선수 교체는 구단당 최대 2회까지 허용됩니다. (6주 이상 부상 대체 제외)');
      }
      if (
        isInSeason &&
        oldP.category === '아시아쿼터' &&
        !isSixWeekInjuryReplacement &&
        (repCounter.asiaRegular ?? 0) >= 2
      ) {
        throw new Error('[공식 KBO 규정] 정규시즌 아시아쿼터 교체는 구단당 최대 2회까지 허용됩니다.');
      }
      if (isInSeason && oldP.category === '외국인') {
        if (isSixWeekInjuryReplacement) repCounter.injury += 1;
        else repCounter.regular += 1;
        next.foreignReplacementsUsedByTeam[repKey] = repCounter;
      } else if (isInSeason && oldP.category === '아시아쿼터') {
        if (isSixWeekInjuryReplacement) repCounter.injury += 1;
        else repCounter.asiaRegular = (repCounter.asiaRegular ?? 0) + 1;
        next.foreignReplacementsUsedByTeam[repKey] = repCounter;
      }
      const deadKrw = !isInSeason ? 0 : usdToKrwBillion(oldP.contract.annualSalary || 0);
      if (deadKrw > 0) {
        next.finances.deadMoneyEntries = next.finances.deadMoneyEntries ?? [];
        next.finances.deadMoneyEntries.push({
          id: `dm-rep-${Date.now()}-${oldP.id}`,
          playerId: oldP.id,
          playerName: oldP.name,
          teamId,
          releasedDate: foreignDateIso,
          releasedSeason: next.season,
          currency: 'USD',
          annualObligationBillion: Number(deadKrw.toFixed(2)),
          remainingSeasons: 1,
          totalRemainingBillion: Number(deadKrw.toFixed(2)),
          reason: `외국인 교체 방출 잔여 보장 연봉`,
        });
      }
      oldP.formerTeamId = teamId;
      oldP.rosterTier = '제외후보';
      oldP.gameDayActive = false;
      oldP.uniformNumber = undefined;
      oldP.contract.status = '만료';
      oldP.contract.yearsRemaining = 0;
      detachDepartedPlayerFromClubInPlace(next, oldP, teamId);
      resetPlayerDissatisfactionOnTransferInPlace(next, oldP, '방출');
    } else if (isInSeason && candidate.category === '외국인' && repCounter.regular > 2) {
      throw new Error('[공식 KBO 규정] 정규시즌 일반 외국인 선수 교체는 구단당 최대 2회까지 허용됩니다. (6주 이상 부상 대체 제외)');
    }

    const slots = getForeignSlotCounts(next, teamId);
    const ruleMods = getActiveKboRuleModifiers(next);
    const foreignQuota = getTeamForeignQuotaLimits(next, teamId, ruleMods.asiaQuotaLimit);
    if (candidate.category === '외국인' && slots.regularCount >= foreignQuota.maxRegular) {
      throw new Error(
        `[공식 KBO 규정] 일반 외국인 슬롯(최대 ${foreignQuota.maxRegular}명)이 모두 찼습니다. 기존 외국인 선수를 계약 해지하거나 교체 지정하세요.`
      );
    }
    if (candidate.category === '아시아쿼터' && slots.asianCount >= foreignQuota.maxAsiaQuota) {
      throw new Error(
        `[공식 KBO 규정] 아시아쿼터 슬롯(최대 ${foreignQuota.maxAsiaQuota}명)이 이미 찼습니다. 기존 선수를 계약 해지하거나 교체 지정하세요.`
      );
    }

    // KBO 공식 일반 외국인 투타 구성 규정 (기존 3명: 동일 보직 최대 2명 / 신생 2027~2028 4명 특례: 동일 보직 최대 3명)
    if (candidate.category === '외국인') {
      const activeRegulars = Object.values(next.players).filter(
        (p) =>
          p.teamId === teamId &&
          p.category === '외국인' &&
          !(Boolean(p.rehabReplacedByPlayerId) && p.rosterTier === '대기') &&
          p.rosterTier !== '제외후보' &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA'
      );
      const sameRoleCount = activeRegulars.filter((p) => p.role === candidate.role).length;
      if (sameRoleCount >= foreignQuota.maxSameRole) {
        throw new Error(
          `[공식 KBO 규정] 일반 외국인 ${foreignQuota.maxRegular}명은 모두 동일 포지션으로 구성할 수 없습니다. (동일 보직 최대 ${foreignQuota.maxSameRole}명 · 현재 ${candidate.role} ${sameRoleCount}명 보유)`
        );
      }
      // 구단 외국인 총액 상한 검사 (기존 3명 $4,000,000 / 신생 4명 특례 $5,000,000 + 재계약 연차당 +$100,000 가산)
      const isPreRolloverOffForCap =
        next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season;
      const reSignBonusCap = activeRegulars.reduce((s, p) => {
        const baseTenure = p.clubTenureSeasons ?? 1;
        const alreadyRenewedNext =
          isPreRolloverOffForCap &&
          (p.contract.endSeason ?? 0) >= contractSeason &&
          (p.acquiredSeason ?? next.season) < contractSeason;
        const effTenure = alreadyRenewedNext ? baseTenure + 1 : baseTenure;
        return s + Math.max(0, effTenure - 1) * 100000;
      }, 0);
      const clubForeignCapUsd = foreignQuota.baseSalaryCapUsd + reSignBonusCap;
      const existingUsd = activeRegulars.reduce(
        (s, p) => s + Math.round((p.contract.totalValue || 0) / Math.max(1, p.contract.years || 1)),
        0
      );
      if (existingUsd + candidate.suggestedTotalUsd > clubForeignCapUsd) {
        throw new Error(
          `[공식 KBO 규정] 구단 일반 외국인 총액 상한($${clubForeignCapUsd.toLocaleString()})을 초과합니다. (기존 연간 합산 $${existingUsd.toLocaleString()} + 신규 $${candidate.suggestedTotalUsd.toLocaleString()})`
        );
      }
    }

    const newId = `${teamId}-F-${candidate.id}-${Date.now()}`;
    const isP = candidate.role === '투수';
    const nationality = candidate.nationality || (candidate.category === '아시아쿼터' ? '일본' : '미국');
    const isVirtCand = Boolean('isVirtual' in candidate && candidate.isVirtual);
    let assignedPortraitUrl: string | undefined =
      'portraitUrl' in candidate ? candidate.portraitUrl : undefined;
    if (isVirtCand) {
      const remainingMarket = (next.virtualForeignMarket ?? []).filter((m) => m.id !== candidate.id);
      const usedUrls = collectUsedVirtualPortraitUrls(next.players, remainingMarket);
      const norm = normalizeVirtualPortraitPath(assignedPortraitUrl);
      const natKey = normalizeVirtualPortraitNationality(nationality, candidate.category);
      const natPool = VIRTUAL_FOREIGN_PORTRAIT_POOLS[natKey];
      if (!norm || !natPool.includes(norm) || usedUrls.has(norm)) {
        assignedPortraitUrl = allocateUniqueVirtualForeignPortraitUrl(
          nationality,
          candidate.category,
          usedUrls,
          `${newId}::${candidate.name}`
        );
      }
    }
    const fLimits = getKboFirstTeamRosterLimits(next);
    const cur1stList = Object.values(next.players).filter(
      (pl) => pl.teamId === teamId && pl.rosterTier === '1군'
    );
    const canEnter1st = cur1stList.length < fLimits.maxRegistered;
    const canActivate1st =
      canEnter1st && cur1stList.filter((pl) => pl.gameDayActive).length < fLimits.maxGameDayActive;
    const computedBirthYear = contractSeason - candidate.age;
    next.players[newId] = {
      id: newId,
      originType: isVirtCand ? 'virtual' : 'real',
      name: candidate.name,
      teamId,
      category: candidate.category,
      nationality,
      licensedPhotoUrl: assignedPortraitUrl,
      previousLeagueClub:
        'previousLeagueClub' in candidate && candidate.previousLeagueClub
          ? candidate.previousLeagueClub
          : candidate.category === '아시아쿼터'
          ? 'JPB / ABL 해외 리그'
          : 'APB / AAA 마이너리그',
      role: candidate.role,
      position: candidate.position,
      pitchRole: isP
        ? candidate.position === 'CL'
          ? '마무리'
          : candidate.position === 'RP'
          ? '중간계투'
          : '선발'
        : undefined,
      age: candidate.age,
      throws: resolveForeignCandidateHandedness(candidate).throws,
      bats: resolveForeignCandidateHandedness(candidate).bats,
      birthYear: computedBirthYear,
      birthDate: generateVirtualBirthDate(
        new SeededRng(((next.seed || 2027) + computedBirthYear * 31 + newId.length * 17) >>> 0),
        computedBirthYear
      ),
      ability: candidate.ability,
      potential: candidate.potential,
      abilityStatus: '확정',
      form: 0,
      fatigue: 0,
      lastPitchedRound: 0,
      consecutiveAppearances: 0,
      rosterTier: canEnter1st ? '1군' : '2군',
      gameDayActive: canActivate1st,
      uniformNumber: allocateTeamUniformNumber(
        next.players,
        teamId,
        false,
        undefined,
        getTeamRetiredNumbers(next, teamId)
      ),
      acquisitionInfo: {
        type: candidate.category === '아시아쿼터' ? '아시아쿼터' : '외국인',
        draftYear: contractSeason,
        label: `${contractSeason}년 ${candidate.category === '아시아쿼터' ? '아시아쿼터' : '외국인'} 영입 (${nationality})`,
      },
      contract: {
        status: '확정',
        currency: 'USD',
        years: 1,
        yearsRemaining: Math.max(1, contractSeason - next.season + 1),
        startSeason: contractSeason,
        endSeason: contractSeason,
        annualSalary: candidate.suggestedSalaryUsd,
        signingBonus: candidate.suggestedSigningBonusUsd,
        totalValue: candidate.suggestedTotalUsd,
        note: `${contractSeason} ${candidate.category} 신규 계약 ($${candidate.suggestedTotalUsd.toLocaleString()})`,
      },
      injury: null,
      morale: '만족',
      trainingFocus: null,
      serviceYears: 0,
      clubTenureSeasons: 1,
      acquiredSeason: contractSeason,
      seasonRatingDelta: 0,
      lastEvaluatedAtTeamGames: 0,
      postseasonIneligibleSeason:
        foreignDateIso > `${next.season}-08-15` &&
        (next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON')
          ? next.season
          : undefined,
      kboAdaptation:
        'initialAdaptation' in candidate && candidate.initialAdaptation
          ? candidate.initialAdaptation
          : candidate.category === '아시아쿼터'
          ? 78
          : 66,
      foreignAdaptationProfile:
        'adaptationRisk' in candidate && candidate.adaptationRisk === '고위험'
          ? '적응난항'
          : 'adaptationRisk' in candidate && candidate.adaptationRisk === '안정'
          ? '빠른적응'
          : '표준',
      stats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
      postseasonStats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
    };
    ensurePlayerRichMetadata(next.players[newId]);
    ensurePlayerOotpRatingsInPlace(next.players[newId]);
    if ('isVirtual' in candidate && candidate.isVirtual) {
      next.players[newId].originType = 'virtual';
    }
    const builtHist = buildInitialPlayerTeamHistory(next.players[newId], contractSeason);
    next.players[newId].careerTeamHistory = builtHist.history;
    next.players[newId].isOneClubMan = builtHist.isOneClubMan;
    enforceClubOfficial68CapInPlace(next, teamId, [newId]);

    const t = next.teams[teamId];
    if (next.players[newId].rosterTier === '1군') {
      if (isP) {
        const wantsStarter =
          candidate.position === 'SP' || next.players[newId].pitchRole === '선발';
        if (wantsStarter && t.rotationOrder.length < 5) {
          next.players[newId].pitchRole = '선발';
          t.rotationOrder.push(newId);
        } else {
          t.bullpenOrder.push(newId);
        }
        if (t.lineupOrder.length < 9) {
          reconcileTeamLineupPositionsInPlace(next, teamId);
        }
      } else {
        if (t.lineupOrder.length < 9) {
          t.lineupOrder.push(newId);
          t.lineupPositions[newId] = candidate.position;
          reconcileTeamLineupPositionsInPlace(next, teamId);
        } else {
          t.benchOrder.push(newId);
        }
      }
    }

    // Remove signed player from virtual foreign market pool
    if (next.virtualForeignMarket) {
      next.virtualForeignMarket = next.virtualForeignMarket.filter(
        (item) => item.id !== candidate.id && item.name !== candidate.name
      );
    }

    // 이중지급 방지: 외국인 계약금(signingBonus)만 체결 시 즉시 현금 집행, 연봉은 시즌 월별 분할 급여로 1회 지급
    if (payFromCash && next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - bonusKrwBillion).toFixed(2));
      next.finances.usdCashPaid += candidate.suggestedSigningBonusUsd;
      next.finances.signingBonusPaidBillion = Number(
        ((next.finances.signingBonusPaidBillion ?? 0) + bonusKrwBillion).toFixed(2)
      );
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + bonusKrwBillion).toFixed(2));
    } else {
      next.finances.usdUnpaid += candidate.suggestedSigningBonusUsd;
    }

    if (candidate.suggestedSigningBonusUsd > 0) {
      next.finances.obligations.push({
        id: `ob-foreign-bonus-${newId}`,
        label: `${candidate.name} [${candidate.category}] 계약금 ($${candidate.suggestedSigningBonusUsd.toLocaleString()} · 연봉 월별 자동정산)`,
        currency: 'USD',
        amount: candidate.suggestedSigningBonusUsd,
        paidAmount: payFromCash && next.finances.cashBalanceBillion !== null ? candidate.suggestedSigningBonusUsd : 0,
      });
    }

    const foreignDate = foreignDateIso;
    autoSettleUnpaidObligationsInPlace(next, { dateIso: foreignDate, logSummary: false });
    next.transactionLogs.unshift({
      id: `tx-foreign-${Date.now()}`,
      date: foreignDate,
      type: '계약',
      teamId,
      summary: `${candidate.name} [${candidate.category}] 영입 확정 ($${candidate.suggestedTotalUsd.toLocaleString()} · 환산 ${totalKrwBillion.toFixed(2)}억)`,
      detail: payFromCash
        ? `${replacePlayerId ? '기존 후보 교체 · ' : ''}계약금 ${bonusKrwBillion.toFixed(2)}억 즉시 집행 (연봉은 월 분할 지급 · 이중지급 방지 · 잔액 ${next.finances.cashBalanceBillion?.toFixed(2)}억)${foreignDateIso > `${next.season}-08-15` && next.phase === 'REGULAR_SEASON' ? ' · 8/15 이후 영입으로 PS 출전 제한' : ''}`
        : replacePlayerId
        ? `기존 후보 교체 후 슬롯 배정`
        : `신규 슬롯 배정`,
    });

    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `foreign-${contractSeason}-${teamId}-${candidate.id}-${newId}`,
        season: contractSeason,
        date: foreignDate,
        category: '외국인·아시아쿼터',
        playerId: newId,
        playerName: candidate.name,
        position: candidate.position,
        previousTeamLabel:
          'previousLeagueClub' in candidate && candidate.previousLeagueClub
            ? candidate.previousLeagueClub
            : `${nationality} 해외리그`,
        acquiringTeamId: teamId,
        contractAmountLabel: `$${candidate.suggestedTotalUsd.toLocaleString()}`,
        note: `${candidate.category} 신규 영입`,
      },
      { pushNewsAlert: false }
    );

    queueMediaInterviewInPlace(next, 'FOREIGN_REPLACEMENT', {
      playerName: candidate.name,
    });
    next.version = bumpVersion(next.version);
    next.updatedAt = new Date().toISOString();
  });
  return { nextCareer, backupSnapshot };
}

/**
 * [공식 KBO 규정] 6주 단기 부상 대체 외국인 선수 영입
 * - 기존 일반 외국인 선수가 6주(42일) 이상 장기 부상 진단 시, 원소속 선수 보유권을 유지한 채 재활 명단('대기')에 등재하고
 *   일반 외국인 교체 횟수(최대 2회)를 차감하지 않고 단기 대체 외국인 선수를 영입합니다. (6주 계약 상한 $150,000)
 */
export function signTempInjuryForeignCandidate(
  career: CareerSave,
  candidate: ForeignScoutCandidate | VirtualForeignPoolItem,
  injuredOriginalPlayerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (next) => {
    const teamId = next.playerTeamId;
    const isInSeason = next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON';
    if (!isInSeason) {
      throw new Error('[공식 KBO 규정] 6주 부상 대체 외국인 제도는 정규시즌·포스트시즌 중에만 활용할 수 있습니다.');
    }
    if (candidate.category !== '외국인') {
      throw new Error('6주 부상 대체 외국인 영입은 일반 외국인 후보만 선택할 수 있습니다.');
    }

    const original = next.players[injuredOriginalPlayerId];
    if (!original || original.teamId !== teamId) {
      throw new Error('부상 재활 명단에 등록할 원소속 외국인 선수를 찾을 수 없습니다.');
    }
    if (original.category !== '외국인') {
      throw new Error('일반 외국인 선수만 6주 부상 대체 외국인 제도를 적용할 수 있습니다.');
    }
    if (original.rosterTier === '제외후보' || original.rosterTier === '은퇴' || original.rosterTier === '해외이적') {
      throw new Error('이미 방출/제외된 선수입니다.');
    }
    if (original.rehabReplacedByPlayerId) {
      throw new Error(`${original.name} 선수는 이미 6주 부상 대체 외인이 투입되어 있습니다.`);
    }
    if (original.tempForeignReplacement) {
      throw new Error('단기 부상 대체 외국인 선수에 대해 중복 부상 대체 영입을 할 수 없습니다.');
    }
    const injuryDays = original.injury?.daysRemaining ?? 0;
    const isSixWeekInjury = Boolean(original.injury && injuryDays >= 42);
    if (!isSixWeekInjury) {
      throw new Error(
        `[공식 KBO 규정] 6주(42일) 이상 재활 진단을 받은 외국인 선수만 부상 대체 외국인 영입이 가능합니다. (현재 ${original.name} 부상 잔여 ${injuryDays}일)`
      );
    }

    const normCandName = candidate.name.replace(/\s+/g, '');
    const activeHolder = Object.values(next.players).find(
      (p) =>
        p.name.replace(/\s+/g, '') === normCandName &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적'
    );
    const overseasHolder = Object.values(next.players).find(
      (p) =>
        p.name.replace(/\s+/g, '') === normCandName &&
        p.rosterTier === '해외이적' &&
        isUnderActiveOverseasContract(next, p)
    );
    if (overseasHolder) {
      throw new Error(
        `${candidate.name} 선수는 현재 해외 리그(APB·JPB)와 계약 중이므로 영입할 수 없습니다.`
      );
    }
    if (activeHolder) {
      throw new Error(`${candidate.name} 선수는 현재 ${KBO_TEAMS[activeHolder.teamId].name} 소속 현역 선수입니다.`);
    }

    // 6주 단기 대체 계약 총액 (KBO 규정: 월 최대 $100,000 → 6주 최대 $150,000)
    const sixWeekUsd = Math.max(
      50_000,
      Math.min(150_000, Math.round((candidate.suggestedTotalUsd * 0.15) / 10_000) * 10_000)
    );
    const sixWeekKrw = usdToKrwBillion(sixWeekUsd);
    const payFromCash = next.finances.cashBalanceBillion !== null;
    if (payFromCash && next.finances.cashBalanceBillion !== null && sixWeekKrw > next.finances.cashBalanceBillion) {
      throw new Error(
        `보유 자금(${next.finances.cashBalanceBillion.toFixed(2)}억 원)이 부족하여 6주 단기 대체 계약(${sixWeekKrw.toFixed(2)}억 원)을 집행할 수 없습니다.`
      );
    }

    const foreignDateIso = getCurrentCareerDate(next).isoDate;
    const ruleMods = getActiveKboRuleModifiers(next);
    const foreignQuota = getTeamForeignQuotaLimits(next, teamId, ruleMods.asiaQuotaLimit);
    const otherActiveRegulars = getForeignSlotCounts(next, teamId).regularPlayers.filter(
      (p) => p.id !== original.id
    );
    const sameRoleCount = otherActiveRegulars.filter((p) => p.role === candidate.role).length;
    if (sameRoleCount >= foreignQuota.maxSameRole) {
      throw new Error(
        `[공식 KBO 규정] 일반 외국인 동일 보직 상한(최대 ${foreignQuota.maxSameRole}명)을 초과할 수 없습니다.`
      );
    }

    // 부상 대체 카운터만 증가 (일반 교체 2회 한도는 미차감!)
    const repKey = `${next.season}-${teamId}`;
    next.foreignReplacementsUsedByTeam = next.foreignReplacementsUsedByTeam ?? {};
    const repCounter = next.foreignReplacementsUsedByTeam[repKey] ?? { regular: 0, injury: 0, asiaRegular: 0 };
    repCounter.injury += 1;
    next.foreignReplacementsUsedByTeam[repKey] = repCounter;

    // 원소속 부상 외국인 → 재활 명단('대기') 이동 (구단 보유권·계약 유지, 현역 슬롯에서 임시 제외)
    const newId = `${teamId}-FTEMP-${candidate.id}-${Date.now()}`;
    const t = next.teams[teamId];
    const wasInLineup = t.lineupOrder.includes(original.id);
    original.rosterTier = '대기';
    original.gameDayActive = false;
    original.rehabReplacedByPlayerId = newId;
    t.lineupOrder = t.lineupOrder.filter((id) => id !== original.id);
    t.benchOrder = t.benchOrder.filter((id) => id !== original.id);
    t.rotationOrder = t.rotationOrder.filter((id) => id !== original.id);
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== original.id);
    if (t.lineupPositions) delete t.lineupPositions[original.id];

    const isP = candidate.role === '투수';
    const nationality = candidate.nationality || '미국';
    const isVirtCand = Boolean('isVirtual' in candidate && candidate.isVirtual);
    let assignedPortraitUrl: string | undefined =
      'portraitUrl' in candidate ? candidate.portraitUrl : undefined;
    if (isVirtCand) {
      const remainingMarket = (next.virtualForeignMarket ?? []).filter((m) => m.id !== candidate.id);
      const usedUrls = collectUsedVirtualPortraitUrls(next.players, remainingMarket);
      const norm = normalizeVirtualPortraitPath(assignedPortraitUrl);
      const natKey = normalizeVirtualPortraitNationality(nationality, '외국인');
      const natPool = VIRTUAL_FOREIGN_PORTRAIT_POOLS[natKey];
      if (!norm || !natPool.includes(norm) || usedUrls.has(norm)) {
        assignedPortraitUrl = allocateUniqueVirtualForeignPortraitUrl(
          nationality,
          '외국인',
          usedUrls,
          `${newId}::${candidate.name}`
        );
      }
    }

    const fLimits = getKboFirstTeamRosterLimits(next);
    const cur1stList = Object.values(next.players).filter(
      (pl) => pl.teamId === teamId && pl.rosterTier === '1군'
    );
    const canEnter1st = cur1stList.length < fLimits.maxRegistered;
    const canActivate1st =
      canEnter1st && cur1stList.filter((pl) => pl.gameDayActive).length < fLimits.maxGameDayActive;
    const computedBirthYear = next.season - candidate.age;

    next.players[newId] = {
      id: newId,
      originType: isVirtCand ? 'virtual' : 'real',
      name: candidate.name,
      teamId,
      category: '외국인',
      nationality,
      licensedPhotoUrl: assignedPortraitUrl,
      previousLeagueClub:
        'previousLeagueClub' in candidate && candidate.previousLeagueClub
          ? candidate.previousLeagueClub
          : 'APB / AAA 마이너리그',
      role: candidate.role,
      position: candidate.position,
      pitchRole: isP
        ? candidate.position === 'CL'
          ? '마무리'
          : candidate.position === 'RP'
          ? '중간계투'
          : '선발'
        : undefined,
      age: candidate.age,
      throws: resolveForeignCandidateHandedness(candidate).throws,
      bats: resolveForeignCandidateHandedness(candidate).bats,
      birthYear: computedBirthYear,
      birthDate: generateVirtualBirthDate(
        new SeededRng(((next.seed || 2027) + computedBirthYear * 31 + newId.length * 17) >>> 0),
        computedBirthYear
      ),
      ability: candidate.ability,
      potential: candidate.potential,
      abilityStatus: '확정',
      form: 0,
      fatigue: 0,
      lastPitchedRound: 0,
      consecutiveAppearances: 0,
      rosterTier: canEnter1st ? '1군' : '2군',
      gameDayActive: canActivate1st,
      uniformNumber: allocateTeamUniformNumber(
        next.players,
        teamId,
        false,
        undefined,
        getTeamRetiredNumbers(next, teamId)
      ),
      acquisitionInfo: {
        type: '외국인',
        draftYear: next.season,
        label: `${next.season}년 6주 부상 대체 외국인 (${original.name} 대체)`,
      },
      contract: {
        status: '확정',
        currency: 'USD',
        years: 1,
        yearsRemaining: 1,
        startSeason: next.season,
        endSeason: next.season,
        annualSalary: sixWeekUsd,
        signingBonus: 0,
        totalValue: sixWeekUsd,
        note: `${next.season} 6주 단기 부상 대체 외국인 계약 ($${sixWeekUsd.toLocaleString()} · 교체횟수 미차감)`,
      },
      tempForeignReplacement: {
        originalPlayerId: original.id,
        originalPlayerName: original.name,
        startRound: next.gamesPlayed,
        minReturnRound: next.gamesPlayed + 36,
        startDate: foreignDateIso,
      },
      injury: null,
      morale: '만족',
      trainingFocus: null,
      serviceYears: 0,
      clubTenureSeasons: 1,
      acquiredSeason: next.season,
      seasonRatingDelta: 0,
      lastEvaluatedAtTeamGames: 0,
      kboAdaptation: 68,
      foreignAdaptationProfile: '표준',
      stats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
      postseasonStats: isP ? emptyPitcherStats(false) : emptyBatterStats(false),
    };
    ensurePlayerRichMetadata(next.players[newId]);
    ensurePlayerOotpRatingsInPlace(next.players[newId]);
    if (isVirtCand) next.players[newId].originType = 'virtual';
    const builtHist = buildInitialPlayerTeamHistory(next.players[newId], next.season);
    next.players[newId].careerTeamHistory = builtHist.history;
    next.players[newId].isOneClubMan = builtHist.isOneClubMan;
    enforceClubOfficial68CapInPlace(next, teamId, [newId]);

    if (next.players[newId].rosterTier === '1군') {
      if (isP) {
        if (candidate.position === 'SP' && !t.rotationOrder.includes(newId)) {
          t.rotationOrder = [newId, ...t.rotationOrder].slice(0, 6);
        } else if (!t.bullpenOrder.includes(newId)) {
          t.bullpenOrder.push(newId);
        }
      } else if (!t.lineupOrder.includes(newId)) {
        if (t.lineupOrder.length < 9) t.lineupOrder.push(newId);
        else t.benchOrder.push(newId);
      }
    }
    if (wasInLineup || t.lineupOrder.length < 9) {
      reconcileTeamLineupPositionsInPlace(next, teamId);
    }

    if (next.virtualForeignMarket) {
      next.virtualForeignMarket = next.virtualForeignMarket.filter((m) => m.id !== candidate.id);
    }

    if (payFromCash && next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - sixWeekKrw).toFixed(2));
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + sixWeekKrw).toFixed(2));
    }

    next.transactionLogs.unshift({
      id: `tx-for-temp-${Date.now()}`,
      date: foreignDateIso,
      type: '계약',
      teamId,
      summary: `[6주 부상 대체 외인] ${candidate.name} 단기 영입 ($${sixWeekUsd.toLocaleString()} · ${original.name} 재활 대체 · 교체횟수 미차감)`,
      detail: `${original.name}(부상 잔여 ${injuryDays}일) 재활 명단 등재 · 최소 6주(36경기) 경과 또는 부상 완치 후 원소속 복귀 / 정식 전환 선택 가능`,
    });

    pushNews(next, {
      date: foreignDateIso,
      category: '이적·계약',
      headline: `[6주 부상 대체 외인] ${KBO_TEAMS[teamId].shortName}, ${original.name} 부상 공백 메울 ${candidate.name} 단기 영입`,
      body: `${KBO_TEAMS[teamId].name}이 6주 이상 장기 부상을 입은 ${original.name} 선수를 재활 명단에 등재하고, 교체 횟수 차감 없이 단기 대체 외국인 ${candidate.name}($${sixWeekUsd.toLocaleString()})을 영입했습니다.`,
      teamId,
      isHighlight: true,
    });

    queueMediaInterviewInPlace(next, 'FOREIGN_REPLACEMENT', {
      playerName: candidate.name,
    });
    next.version = bumpVersion(next.version);
    next.updatedAt = new Date().toISOString();
  });
  return { nextCareer, backupSnapshot };
}

/**
 * [공식 KBO 규정] 6주 부상 대체 외국인 선수 사후 처리
 * - 'return_original': 원소속 외국인 복귀 & 단기 대체 외인 계약 종료 (일반 교체 횟수 0회 차감)
 * - 'promote_temp': 단기 대체 외인을 정식 외국인으로 전환 & 원소속 외국인 웨이버 공시 (일반 교체 1회 차감)
 */
export function resolveTempInjuryForeign(
  career: CareerSave,
  tempPlayerId: string,
  decision: 'return_original' | 'promote_temp'
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const { nextCareer, backupSnapshot, result } = executeAtomicCareerMutation(career, (next) => {
    const teamId = next.playerTeamId;
    const tempP = next.players[tempPlayerId];
    if (!tempP || tempP.teamId !== teamId || !tempP.tempForeignReplacement) {
      throw new Error('처리할 6주 부상 대체 외국인 선수를 찾을 수 없습니다.');
    }
    const meta = tempP.tempForeignReplacement;
    const origP = next.players[meta.originalPlayerId];
    const dateIso = getCurrentCareerDate(next).isoDate;
    const t = next.teams[teamId];

    if (decision === 'return_original') {
      if (!origP || origP.teamId !== teamId) {
        throw new Error('복귀시킬 원소속 외국인 선수를 찾을 수 없습니다.');
      }
      if (origP.injury && origP.injury.daysRemaining > 0) {
        throw new Error(
          `원소속 외국인 ${origP.name} 선수가 아직 부상 재활 중입니다 (잔여 ${origP.injury.daysRemaining}일). 완치 후 복귀하거나 대체 외인 정식 전환을 선택해 주세요.`
        );
      }
      if (
        (next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON') &&
        next.gamesPlayed < meta.minReturnRound
      ) {
        const remainGames = meta.minReturnRound - next.gamesPlayed;
        throw new Error(
          `[공식 KBO 규정] 6주 부상 대체 외국인 투입 후 원소속 외국인 복귀는 최소 6주(36경기) 경과 시점부터 가능합니다 (잔여 ${remainGames}경기). 조기 전환이 필요하면 [정식 전환]을 선택하세요.`
        );
      }

      // 단기 대체 외인 계약 종료 (교체 횟수 0회 차감!)
      tempP.tempForeignReplacement = null;
      tempP.formerTeamId = teamId;
      tempP.rosterTier = '제외후보';
      tempP.gameDayActive = false;
      tempP.uniformNumber = undefined;
      tempP.contract.status = '만료';
      tempP.contract.yearsRemaining = 0;
      tempP.contract.note = `${next.season} 6주 부상 대체 계약 종료 (원소속 ${origP.name} 복귀)`;
      detachDepartedPlayerFromClubInPlace(next, tempP, teamId);

      // 원소속 외국인 현역 복귀
      origP.rehabReplacedByPlayerId = null;
      const fLimits = getKboFirstTeamRosterLimits(next);
      const cur1st = Object.values(next.players).filter(
        (pl) => pl.teamId === teamId && pl.rosterTier === '1군'
      );
      origP.rosterTier = cur1st.length < fLimits.maxRegistered ? '1군' : '2군';
      origP.gameDayActive =
        origP.rosterTier === '1군' &&
        cur1st.filter((pl) => pl.gameDayActive).length < fLimits.maxGameDayActive;
      if (origP.rosterTier === '1군') {
        if (origP.role === '투수') {
          if (origP.position === 'SP' && !t.rotationOrder.includes(origP.id)) {
            t.rotationOrder = [origP.id, ...t.rotationOrder].slice(0, 6);
          } else if (!t.bullpenOrder.includes(origP.id)) {
            t.bullpenOrder.push(origP.id);
          }
        } else if (!t.lineupOrder.includes(origP.id)) {
          if (t.lineupOrder.length < 9) t.lineupOrder.push(origP.id);
          else t.benchOrder.push(origP.id);
        }
      }
      reconcileTeamLineupPositionsInPlace(next, teamId);

      next.transactionLogs.unshift({
        id: `tx-temp-return-${Date.now()}`,
        date: dateIso,
        type: '엔트리',
        teamId,
        summary: `[6주 대체 종료 · 원소속 복귀] ${origP.name} 복귀 · ${tempP.name} 계약 종료 (교체 횟수 미차감)`,
      });

      next.version = bumpVersion(next.version);
      next.updatedAt = new Date().toISOString();
      return `${origP.name} 선수가 부상에서 복귀하고 단기 대체 외인 ${tempP.name}의 계약이 종료되었습니다 (일반 교체 횟수 0회 차감).`;
    }

    // decision === 'promote_temp': 정식 외국인 전환 (일반 교체 1회 차감!)
    const isInSeason = next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON';
    if (isInSeason) {
      const repKey = `${next.season}-${teamId}`;
      next.foreignReplacementsUsedByTeam = next.foreignReplacementsUsedByTeam ?? {};
      const repCounter = next.foreignReplacementsUsedByTeam[repKey] ?? { regular: 0, injury: 0, asiaRegular: 0 };
      if (repCounter.regular >= 2) {
        throw new Error(
          `[공식 KBO 규정] 일반 외국인 교체 횟수(2/2회)를 이미 모두 소진해 정식 전환이 불가합니다. 원소속 선수(${meta.originalPlayerName}) 복귀만 가능합니다.`
        );
      }
      repCounter.regular += 1;
      next.foreignReplacementsUsedByTeam[repKey] = repCounter;
    }

    tempP.tempForeignReplacement = null;
    tempP.contract.note = `${next.season} 외국인 정식 전환 계약 (${meta.originalPlayerName} 교체 · 1회 차감)`;
    tempP.acquisitionInfo = {
      type: '외국인',
      draftYear: next.season,
      label: `${next.season}년 부상 대체 → 정식 외국인 전환`,
    };

    if (origP && origP.teamId === teamId) {
      origP.rehabReplacedByPlayerId = null;
      origP.formerTeamId = teamId;
      origP.rosterTier = '제외후보';
      origP.gameDayActive = false;
      origP.uniformNumber = undefined;
      origP.contract.status = '만료';
      origP.contract.yearsRemaining = 0;
      origP.contract.note = `${next.season} 시즌 웨이버 공시 (${tempP.name} 정식 전환에 따른 계약 해지)`;
      detachDepartedPlayerFromClubInPlace(next, origP, teamId);
      resetPlayerDissatisfactionOnTransferInPlace(next, origP, '방출');
    }

    next.transactionLogs.unshift({
      id: `tx-temp-promote-${Date.now()}`,
      date: dateIso,
      type: '계약',
      teamId,
      summary: `[6주 대체 → 정식 외국인 전환] ${tempP.name} 정식 등록 · ${meta.originalPlayerName} 웨이버 공시 (일반 교체 1회 차감)`,
    });

    next.version = bumpVersion(next.version);
    next.updatedAt = new Date().toISOString();
    return `${tempP.name} 선수를 정식 외국인으로 전환하고 ${meta.originalPlayerName} 선수를 웨이버 공시했습니다 (일반 교체 1회 차감).`;
  });

  return { nextCareer, backupSnapshot, message: result };
}

/**
 * AI 구단 샐러리캡 하한(Floor) 자동 준수 보정 (2027~ 하한제 발효 시즌 적용)
 * - 다시즌 진행 시 AI 구단 상위 40인 보수 총액이 KBO 경쟁균형세 하한선 아래로 떨어지는 현상을 방지하기 위해
 *   하한 미달 AI 구단의 핵심 1군 국내 선수 연봉을 현실적인 수준으로 상향 조정합니다.
 */
export function enforceAiClubSalaryCapFloorsInPlace(
  next: CareerSave,
  targetSeason: number
): void {
  const floorBillion = getAnnualKboFloorBillion(targetSeason);
  if (floorBillion === null || floorBillion <= 0) return;

  const savedSeason = next.season;
  next.season = targetSeason;
  try {
    for (const tid of getActiveTeamIds(next)) {
      if (tid === next.playerTeamId) continue;
      const summary = computeSalaryCapSummary(next, tid);
      const targetFloor = Number((floorBillion * 1.02).toFixed(2)); // 하한선 +2% 안전 마진
      if (summary.teamTop40PayrollBillion >= targetFloor) continue;

      const deficit = targetFloor - summary.teamTop40PayrollBillion;
      // 1군/2군 국내 단년 재계약 가능 선수(신인 1년차·육성·군복무 제외) 중 상위 주축 선수들에게 비례 배분
      const eligible = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === tid &&
            p.category === '국내' &&
            p.contract.currency === 'KRW' &&
            (p.rosterTier === '1군' || p.rosterTier === '2군') &&
            !isMilitaryServing(p.militaryStatus) &&
            (p.serviceYears ?? 0) >= 1 &&
            (p.contract.years ?? 1) <= 1
        )
        .sort((a, b) => b.ability - a.ability)
        .slice(0, 28);

      if (eligible.length === 0) continue;
      let remaining = deficit;
      for (let pass = 0; pass < 2 && remaining > 0.05; pass++) {
        const totalWeight = eligible.reduce((s, p) => s + Math.max(1, p.ability - 58), 0);
        for (const p of eligible) {
          if (remaining <= 0.05) break;
          const share = Math.min(remaining, (remaining * Math.max(1, p.ability - 58)) / Math.max(1, totalWeight) * 1.35);
          const maxCap = p.ability >= 84 ? 28 : p.ability >= 78 ? 19 : p.ability >= 72 ? 12 : 7.5;
          const curSal = p.contract.annualSalary || 0.33;
          const nextSal = Number(Math.min(maxCap, curSal + share).toFixed(2));
          const added = Math.max(0, nextSal - curSal);
          if (added > 0) {
            p.contract.annualSalary = nextSal;
            p.contract.totalValue = nextSal;
            remaining -= added;
          }
        }
      }
    }
  } finally {
    next.season = savedSeason;
  }
}

export interface TradeCounterOffer {
  description: string;
  extraCashBillion?: number;
  requestedPickRound?: 1 | 2 | 3;
  requestedPlayerId?: string;
  requestedPlayerName?: string;
  /** 재협상 라운드 안내 (AI 역제안을 반영해 추가 협상 가능) */
  negotiationTip?: string;
}

export interface TradeEvaluationResult {
  decision: '수락' | '조건부' | '거절';
  giveScore: number;
  receiveScore: number;
  /** 순수 실력·나이·연봉 기준 시장 가치 합산 */
  giveMarketScore?: number;
  receiveMarketScore?: number;
  /** 프랜차이즈 상징성에 따른 상대 구단 추가 프리미엄 */
  franchiseSymbolicGap?: number;
  /** 선수별 상세 가치 평가 내역(낮은 지수 사유 · 상징성 프리미엄 포함) */
  giveBreakdowns?: TradePlayerValuationBreakdown[];
  receiveBreakdowns?: TradePlayerValuationBreakdown[];
  aiStance: '우승도전 (즉시전력 선호)' | '중위권 균형' | '리빌딩 (유망주·지명권 선호)';
  reason: string;
  counterOffer?: TradeCounterOffer;
}

function scorePlayerTradeValue(p: Player, preferYouth: boolean): number {
  const ageFactor = preferYouth
    ? p.age <= 24
      ? 18
      : p.age <= 28
      ? 8
      : p.age <= 32
      ? -2
      : -14
    : p.age <= 24
    ? 10
    : p.age <= 30
    ? 10
    : p.age <= 33
    ? 3
    : -8;
  const potBonus = (p.potential - p.ability) * (preferYouth ? 1.1 : 0.65);
  const categoryPenalty = p.category !== '국내' ? -15 : 0;
  return Math.round(p.ability * (preferYouth ? 1.25 : 1.48) + potBonus + ageFactor + categoryPenalty);
}

const DRAFT_PICK_TRADE_VALUE: Record<number, number> = {
  1: 48,
  2: 24,
  3: 13,
  4: 7,
  5: 4,
};

/**
 * 지명권 예상 순번 가중치 — KBO 신인 드래프트는 시즌 순위 역순으로 지명하므로
 * 하위권 구단의 1라운드 지명권(전체 1~3순위급)은 훨씬 귀하게 평가한다.
 * slot: 1 = 전체 1순위 (해당 라운드 첫 번째 지명)
 */
function draftPickSlotMultiplier(round: number, slot: number): number {
  if (round === 1) {
    const table = [2.0, 1.8, 1.6, 1.42, 1.27, 1.15, 1.07];
    return table[slot - 1] ?? 1.0;
  }
  if (round === 2) {
    const table = [1.2, 1.14, 1.08, 1.04];
    return table[slot - 1] ?? 1.0;
  }
  if (round === 3) {
    const table = [1.12, 1.08, 1.04];
    return table[slot - 1] ?? 1.0;
  }
  return 1.0;
}

/** 구단 원소속 차기 지명권의 예상 순번 (현재 순위 역순, 시즌 전에는 직전 시즌 최종 순위 역순) */
export function projectedDraftSlotForTeam(career: CareerSave, teamId: TeamId): number {
  // 개막 전·오프시즌(정규시즌 0경기)에는 저장된 차기 드래프트 순서(직전 시즌 역순)를 우선 사용
  const hasRegularGames = (career.gamesLedger ?? []).some((g) => !g.isPostseason);
  const order =
    !hasRegularGames && Array.isArray(career.nextSeasonDraftOrder) && career.nextSeasonDraftOrder.length > 0
      ? career.nextSeasonDraftOrder
      : computeReverseDraftOrder(career);
  const idx = order.indexOf(teamId);
  return idx >= 0 ? idx + 1 : Math.ceil(order.length / 2);
}

/** 지명권 표시 라벨 (자체 지명권 vs 타팀 양수 지명권 구분) */
export function formatDraftPickAssetLabel(pick: TradeDraftPickAsset, currentOwnerTeamId: TeamId): string {
  const origShort = KBO_TEAMS[pick.originalTeamId].shortName;
  return pick.originalTeamId === currentOwnerTeamId
    ? `${origShort} ${pick.round}R`
    : `${origShort} ${pick.round}R(양수)`;
}

function dedupeDraftPickAssets(picks: TradeDraftPickAsset[] | undefined): TradeDraftPickAsset[] {
  if (!picks || picks.length === 0) return [];
  const seen = new Set<string>();
  const out: TradeDraftPickAsset[] = [];
  for (const pk of picks) {
    const key = `${pk.round}:${pk.originalTeamId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ round: pk.round, originalTeamId: pk.originalTeamId });
  }
  return out;
}

function resolveSideDraftPicks(
  career: CareerSave,
  ownerTeamId: TeamId,
  legacyRound: 1 | 2 | 3 | null | undefined,
  explicitPicks: TradeDraftPickAsset[] | undefined
): TradeDraftPickAsset[] {
  if (explicitPicks && explicitPicks.length > 0) {
    return dedupeDraftPickAssets(explicitPicks);
  }
  if (!legacyRound) return [];
  const owned = getTeamOwnedUpcomingDraftPicks(career, ownerTeamId, TRADEABLE_DRAFT_PICK_MAX_ROUND).filter(
    (p) => p.round === legacyRound
  );
  const preferred = owned.find((p) => p.originalTeamId === ownerTeamId) ?? owned[0];
  return [preferred ?? { round: legacyRound, originalTeamId: ownerTeamId }];
}

function evaluateSingleDraftPickTradeValue(
  career: CareerSave,
  pick: TradeDraftPickAsset,
  side: 'GIVE' | 'RECEIVE',
  preferYouth: boolean,
  isContender: boolean
): number {
  const baseVal = DRAFT_PICK_TRADE_VALUE[pick.round] ?? 4;
  const slot = projectedDraftSlotForTeam(career, pick.originalTeamId);
  const slotMult = draftPickSlotMultiplier(pick.round, slot);
  if (side === 'GIVE') {
    return Math.round(baseVal * slotMult * (preferYouth ? 1.28 : isContender ? 0.78 : 0.95));
  }
  return Math.round(
    baseVal * slotMult * (preferYouth ? 1.38 : isContender ? 0.98 : 1.15) +
      (pick.round === 1 && slot <= 3 ? 14 : 0)
  );
}

/** KBO 현실적 단일 트레이드 현금 포함 상한 (억 원) */
export const MAX_KBO_TRADE_CASH_BILLION = 10;

function computeDiminishingCashTradeValue(cashBillion: number, isRebuilder: boolean): number {
  const clamped = Math.max(0, Math.min(MAX_KBO_TRADE_CASH_BILLION, cashBillion));
  if (clamped <= 0) return 0;
  // KBO 트레이드에서 현금은 보조 균형 카드(체감 효용): 3억 이하 4.0~4.8pt/억, 3~10억은 1.8~2.4pt/억
  const tier1 = Math.min(3, clamped);
  const tier2 = Math.max(0, clamped - 3);
  const val = tier1 * (isRebuilder ? 4.8 : 3.8) + tier2 * (isRebuilder ? 2.4 : 1.7);
  return Math.round(val);
}

export interface PositionalNeedAssessment {
  needScore: number; // -10 (심각한 포지션 중복) ~ +14 (핵심 취약 포지션 보강)
  isSurplus: boolean;
  label: string;
}

/**
 * 구단의 현재 1군 전력 대비 해당 선수 포지션의 보강 필요도를 산출한다.
 * - 부족 포지션일수록 높은 양수 점수, 이미 상위 자원이 포화 상태면 음수(잉여) 처리
 */
export function computeTradePositionalNeed(
  career: CareerSave,
  teamId: TeamId,
  candidate: Player
): PositionalNeedAssessment {
  const clubActive = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.rosterTier === '1군' &&
      !p.injury &&
      !isMilitaryServing(p.militaryStatus)
  );

  if (candidate.role === '투수') {
    const isStarter = candidate.position === 'SP' || candidate.pitchRole === '선발';
    const sameRole = clubActive
      .filter((p) =>
        p.role === '투수' &&
        (isStarter
          ? p.position === 'SP' || p.pitchRole === '선발'
          : p.position !== 'SP' && p.pitchRole !== '선발')
      )
      .sort((a, b) => b.ability - a.ability);

    const targetDepth = isStarter ? 5 : 6;
    const benchmark = sameRole[Math.min(sameRole.length - 1, targetDepth - 1)]?.ability ?? 66;
    const upgradeGap = candidate.ability - benchmark;

    if (sameRole.length < targetDepth - 1) {
      return { needScore: 12, isSurplus: false, label: isStarter ? '선발진 인원 부족' : '불펜 뎁스 부족' };
    }
    if (upgradeGap >= 6) {
      return { needScore: 10, isSurplus: false, label: isStarter ? '선발 로테이션 즉시 강화' : '필승조 즉시 강화' };
    }
    if (upgradeGap >= 2) {
      return { needScore: 5, isSurplus: false, label: isStarter ? '선발 뎁스 보강' : '불펜 보강' };
    }
    if (upgradeGap <= -4 && sameRole.length >= targetDepth) {
      return { needScore: -7, isSurplus: true, label: isStarter ? '선발 자원 포화' : '불펜 자원 포화' };
    }
    return { needScore: 0, isSurplus: false, label: '투수진 균형' };
  }

  // 타자 포지션별 필요도 (동일 포지션 1군 주전 대비 업그레이드 여부)
  const posGroup = (pos: string): string =>
    pos === 'LF' || pos === 'CF' || pos === 'RF' ? 'OF' : pos;
  const candGroup = posGroup(candidate.position);
  const samePos = clubActive
    .filter((p) => p.role === '타자' && (p.position === candidate.position || (candGroup === 'OF' && posGroup(p.position) === 'OF')))
    .sort((a, b) => b.ability - a.ability);

  const starterSlots = candGroup === 'OF' ? 3 : 1;
  const currentStarter = samePos[starterSlots - 1];
  const starterAbil = currentStarter?.ability ?? 65;
  const upgradeGap = candidate.ability - starterAbil;

  if (!currentStarter || starterAbil <= 70) {
    return { needScore: 13, isSurplus: false, label: `${candidate.position} 주전 공백 보강` };
  }
  if (upgradeGap >= 5) {
    return { needScore: 10, isSurplus: false, label: `${candidate.position} 주전 업그레이드` };
  }
  if (upgradeGap >= 1) {
    return { needScore: 4, isSurplus: false, label: `${candidate.position} 전력 보강` };
  }
  if (upgradeGap <= -4 && samePos.length >= starterSlots + 1) {
    return { needScore: -8, isSurplus: true, label: `${candidate.position} 포지션 포화` };
  }
  return { needScore: -1, isSurplus: samePos.length >= starterSlots + 2 && candidate.ability < starterAbil, label: `${candidate.position} 기존 주전 보유` };
}

function isTeamCoreStarter(career: CareerSave, teamId: TeamId, p: Player): boolean {
  if (p.rosterTier !== '1군') return false;
  if (p.ability >= 81) return true;
  const team = career.teams[teamId];
  if (!team) return false;
  const inMainLineup = team.lineupOrder.slice(0, 6).includes(p.id);
  const inTopRotation = team.rotationOrder.slice(0, 3).includes(p.id);
  return (inMainLineup || inTopRotation) && p.ability >= 78;
}

function deterministicTradeReluctance(seed: number, key: string): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 1000) / 1000;
}

export interface TradeExtraAssets {
  /** 상대 구단으로부터 트레이드 대가로 수취할 현금 (억 원, 최대 10억) */
  receiveCashBillion?: number;
  /** 상대 구단으로부터 수취할 차기 신인 드래프트 지명권 (단일 레거시 호환, 1~3라운드) */
  receiveDraftPickRound?: 1 | 2 | 3 | null;
  /** 우리 구단이 양도할 다중 드래프트 지명권 목록 (자체 + 타팀 양수 지명권, 1~5라운드) */
  giveDraftPicks?: TradeDraftPickAsset[];
  /** 상대 구단으로부터 수취할 다중 드래프트 지명권 목록 (자체 + 타팀 양수 지명권, 1~5라운드) */
  receiveDraftPicks?: TradeDraftPickAsset[];
  /** 리얼 스카우팅(전장의 안개) 활성 시 미정찰 상대 선수 OVR/요구점수 텍스트 마스킹 */
  fogOfWarScouting?: boolean;
}

/**
 * 트레이드 양측 구성 검증:
 * - 최소 1명의 선수가 포함되거나, 양 구단 모두 드래프트 지명권을 포함(지명권 트레이드 업·다운·픽 스왑)해야 한다.
 * - 양 구단 모두 선수·지명권·현금 중 하나 이상을 내놓아야 한다.
 */
function describeTradeSidesProblem(
  givePlayerIds: string[],
  receivePlayerIds: string[],
  giveCashBillion: number,
  draftPickRound: 1 | 2 | 3 | null | undefined,
  extras?: TradeExtraAssets
): string | null {
  const giveHasPick = Boolean(draftPickRound) || (extras?.giveDraftPicks?.length ?? 0) > 0;
  const receiveHasPick = Boolean(extras?.receiveDraftPickRound) || (extras?.receiveDraftPicks?.length ?? 0) > 0;
  if (givePlayerIds.length + receivePlayerIds.length === 0 && !(giveHasPick && receiveHasPick)) {
    return '트레이드에는 최소 1명 이상의 선수가 포함되거나, 양 구단 모두 지명권을 교환(픽 트레이드)해야 합니다.';
  }
  const giveHasAsset = givePlayerIds.length > 0 || giveHasPick || (giveCashBillion ?? 0) > 0;
  const receiveHasAsset =
    receivePlayerIds.length > 0 || receiveHasPick || (extras?.receiveCashBillion ?? 0) > 0;
  if (!giveHasAsset) return '우리 구단이 내줄 선수·지명권·현금 중 하나 이상을 선택하세요.';
  if (!receiveHasAsset) return '상대 구단에서 받을 선수·지명권·현금 중 하나 이상을 선택하세요.';
  return null;
}
export function evaluateTradeProposal(
  career: CareerSave,
  targetTeamId: TeamId,
  givePlayerIds: string[],
  receivePlayerIds: string[],
  cashIncludeBillion = 0,
  draftPickRound?: 1 | 2 | 3 | null,
  extras?: TradeExtraAssets
): TradeEvaluationResult {
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const aiRow = standings.find((r) => r.teamId === targetTeamId);
  const myRow = standings.find((r) => r.teamId === career.playerTeamId);
  const aiRank = aiRow && aiRow.games > 0 ? aiRow.rank : KBO_TEAMS[targetTeamId].prevRank2025;
  const myRank = myRow && myRow.games > 0 ? myRow.rank : KBO_TEAMS[career.playerTeamId].prevRank2025;
  const isContender = aiRank <= 4;
  const isUserContender = myRank <= 5;
  const preferYouth = aiRank >= 7;
  const aiStance: TradeEvaluationResult['aiStance'] =
    aiRank <= 3 ? '우승도전 (즉시전력 선호)' : aiRank >= 7 ? '리빌딩 (유망주·지명권 선호)' : '중위권 균형';

  const sidesProblem = describeTradeSidesProblem(givePlayerIds, receivePlayerIds, cashIncludeBillion, draftPickRound, extras);
  if (sidesProblem) {
    return {
      decision: '거절',
      giveScore: 0,
      receiveScore: 0,
      aiStance,
      reason: sidesProblem,
    };
  }

  // 에디터: 트레이드 무조건 수락 모드 활성화 시 즉시 승인
  if (career.editorForceTrades) {
    return {
      decision: '수락',
      giveScore: 100,
      receiveScore: 100,
      aiStance,
      reason: '[에디터] 트레이드 무조건 수락 모드가 활성화되어 상대 구단이 제안을 수락했습니다.',
    };
  }

  const givePlayers = givePlayerIds.map((id) => career.players[id]).filter(Boolean);
  const receivePlayers = receivePlayerIds.map((id) => career.players[id]).filter(Boolean);
  const resolvedGivePicks = resolveSideDraftPicks(
    career,
    career.playerTeamId,
    draftPickRound,
    extras?.giveDraftPicks
  );
  const resolvedReceivePicks = resolveSideDraftPicks(
    career,
    targetTeamId,
    extras?.receiveDraftPickRound ?? null,
    extras?.receiveDraftPicks
  );

  // #29, #30, #33: Official KBO trade deadline, eligibility audit & duplicate contract/pick guard
  const compliance = validateTradeCompliance(career, {
    targetTeamId,
    myPlayerIds: givePlayerIds,
    theirPlayerIds: receivePlayerIds,
    draftPickRound,
    receiveDraftPickRound: extras?.receiveDraftPickRound ?? null,
    giveDraftPicks: extras?.giveDraftPicks?.length ? extras.giveDraftPicks : undefined,
    receiveDraftPicks: extras?.receiveDraftPicks?.length ? extras.receiveDraftPicks : undefined,
  });
  if (!compliance.valid) {
    return {
      decision: '거절',
      giveScore: 0,
      receiveScore: 0,
      aiStance,
      reason: compliance.reason ?? 'KBO 트레이드 승인 규정에 위배되어 거래가 차단되었습니다.',
    };
  }

  // 현실적 KBO 트레이드 평가 엔진:
  // - 비선형(볼록) 스타·유망주 가치 곡선 (백업 다수 묶음·현금 위주 영입 원천 차단)
  // - 우승 경쟁 구단(즉시전력 보호) vs 리빌딩 구단(차세대 코어 유망주 보호)
  // - 직접 순위 경쟁 구단 및 라이벌 구단 프리미엄
  // - 포지션 필요도·대체 자원 부재·프랜차이즈 상징성 보호
  // - 다중 지명권 및 타팀 양수 지명권은 각 원소속 구단 예상 드래프트 순번으로 정밀 가치 평가
  const giveBreakdowns = givePlayers.map((p) => evaluatePlayerTradeValuationDetailed(career, p));
  const receiveBreakdowns = receivePlayers.map((p) => evaluatePlayerTradeValuationDetailed(career, p));
  const givePosNeeds = givePlayers.map((p) => computeTradePositionalNeed(career, targetTeamId, p));

  const giveCashBillion = Math.max(0, Number((cashIncludeBillion || 0).toFixed(1)));
  const receiveCashBillion = Math.max(0, Number((extras?.receiveCashBillion || 0).toFixed(1)));

  const pickVal = resolvedGivePicks.reduce(
    (sum, pk) => sum + evaluateSingleDraftPickTradeValue(career, pk, 'GIVE', preferYouth, isContender),
    0
  );
  const cashVal = computeDiminishingCashTradeValue(giveCashBillion, preferYouth);
  const receivePickVal = resolvedReceivePicks.reduce(
    (sum, pk) => sum + evaluateSingleDraftPickTradeValue(career, pk, 'RECEIVE', preferYouth, isContender),
    0
  );
  const receiveCashVal =
    receiveCashBillion > 0
      ? Math.round(
          computeDiminishingCashTradeValue(receiveCashBillion, false) *
            (preferYouth ? 1.2 : isContender ? 1.02 : 1.1)
        )
      : 0;

  const giveMarketScore = giveBreakdowns.reduce((s, b) => s + b.skillMarketIndex, 0);
  const receiveMarketScore = receiveBreakdowns.reduce((s, b) => s + b.skillMarketIndex, 0);
  const franchiseSymbolicGap = receiveBreakdowns.reduce((s, b) => s + b.homeClubSymbolicPremium, 0);

  // 개별 제시 카드 평가 점수 (포지션 필요도 + 우승/리빌딩 성향 반영)
  const givePieceScores = givePlayers.map((p, idx) => {
    const bd = giveBreakdowns[idx];
    const need = givePosNeeds[idx];
    let stanceAdj = 0;
    if (preferYouth) {
      if (p.age <= 24 && p.potential >= 82) stanceAdj += 14;
      else if (p.age <= 24 && p.potential >= 77) stanceAdj += 7;
      else if (p.age >= 32) stanceAdj -= 14;
    } else if (isContender) {
      if (p.rosterTier === '1군' && p.ability >= 79) stanceAdj += 12;
      else if (p.rosterTier === '1군' && p.ability >= 75) stanceAdj += 5;
      else if (p.ability < 70 && p.age <= 23) stanceAdj -= 9;
    }
    const needAdj = need.needScore;
    return Math.max(4, Math.round(bd.marketClubValue * 1.05 + stanceAdj + needAdj));
  });

  const diffCfg = DIFFICULTY_CONFIG[career.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움'];
  const isHardPlusTrade = career.difficulty === '극한' || career.difficulty === '레전드';
  const isLegendTrade = career.difficulty === '레전드';

  // 다수 선수 묶음 강한 체감 가중치 (잡선수·백업 여러 명으로 주전/유망주 1명 교환 악용 원천 차단)
  const giveEntries = givePlayers
    .map((p, idx) => ({ p, score: givePieceScores[idx], market: giveBreakdowns[idx].skillMarketIndex }))
    .sort((a, b) => b.score - a.score);
  const bundleWeights = isLegendTrade
    ? [1.0, 0.42, 0.16, 0.06]
    : isHardPlusTrade
    ? [1.0, 0.48, 0.22, 0.1]
    : [1.0, 0.58, 0.28, 0.14];
  const extraPieceCount = Math.max(0, givePlayers.length - receivePlayers.length);
  const weightedGivePlayerScore = giveEntries.reduce((sum, entry, idx) => {
    let w = extraPieceCount > 0 ? (bundleWeights[idx] ?? 0.12) : 1.0;
    // 2번째 이후 카드가 1군 비주전·저잠재력 백업(OVR<=69 & POT<=76)이면 실질 기여도 대폭 축소
    if (idx >= 1 && extraPieceCount > 0 && entry.p.ability <= 69 && entry.p.potential <= 76) {
      w *= 0.45;
    }
    return sum + Math.round(entry.score * w);
  }, 0);
  const giveScore = weightedGivePlayerScore + cashVal + pickVal;

  const isYoungCorePlayer = (p: Player): boolean =>
    p.age <= 24 && (p.potential >= 83 || (p.ability >= 77 && p.potential >= 80));

  const rawReceiveScore = receivePlayers.reduce((s, p, idx) => {
    const bd = receiveBreakdowns[idx];
    let stanceAdj = 0;
    if (preferYouth) {
      if (isYoungCorePlayer(p)) stanceAdj += 22;
      else if (p.age <= 24 && p.potential >= 78) stanceAdj += 12;
      else if (p.age >= 32) stanceAdj -= 5;
    } else if (isContender) {
      if (p.rosterTier === '1군' && p.ability >= 78) stanceAdj += 16;
      else if (p.rosterTier === '1군' && p.ability >= 75) stanceAdj += 9;
    }
    // 핵심 주전 및 차세대 코어 보호 프리미엄 (트레이드 요청 시 완화)
    const isCore = isTeamCoreStarter(career, targetTeamId, p);
    const coreProtection =
      !p.tradeRequested
        ? isCore
          ? p.ability >= 83
            ? 26
            : 15
          : isYoungCorePlayer(p)
          ? 20
          : 0
        : 0;
    return s + Math.round(bd.homeClubValue * 1.05 + stanceAdj + coreProtection);
  }, 0);

  // 다중 핵심 스타 동시 영입 할증 (예: 김서훈 + 조유민처럼 주축 2명 이상 동시 매입 시 현실적 불가 수준으로 급증)
  const highCoreReceiveCount = receivePlayers.filter(
    (p) => !p.tradeRequested && (p.ability >= 76 || isYoungCorePlayer(p))
  ).length;
  const multiCoreMultiplier =
    highCoreReceiveCount >= 2 ? 1 + 0.28 * (highCoreReceiveCount - 1) : 1.0;
  const receiveScore = Math.round(rawReceiveScore * multiCoreMultiplier) + receiveCashVal + receivePickVal;

  // 과도한 인원 묶음(한쪽 4명 초과) 거래 방지
  if (givePlayers.length > 4 || receivePlayers.length > 4) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: '단일 트레이드에서 구단당 4명을 초과하는 과도한 대량 거래는 현실성 규정에 따라 제한됩니다.',
    };
  }

  // 모든 10개 구단 프랜차이즈 스타(지수 95+ / 레전드) 트레이드 보호 (상대 구단 + 내 구단 모두 검사)
  for (const p of [...receivePlayers, ...givePlayers]) {
    const legendGate = evaluateLegendTradeAvailability(career, p, {
      ownerInitiated: p.teamId === career.playerTeamId,
    });
    if (legendGate.isLegend && !legendGate.available) {
      return {
        decision: '거절',
        giveScore,
        receiveScore,
        giveMarketScore,
        receiveMarketScore,
        franchiseSymbolicGap,
        giveBreakdowns,
        receiveBreakdowns,
        aiStance,
        reason: legendGate.reason,
      };
    }
  }

  // KBO 현실 현금 트레이드 상한 검증 (양방향 각각 단일 트레이드 현금 10억 초과 차단)
  if (giveCashBillion > MAX_KBO_TRADE_CASH_BILLION || receiveCashBillion > MAX_KBO_TRADE_CASH_BILLION) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `KBO 현실 트레이드 기준상 단일 트레이드 현금 포함 한도는 최대 ${MAX_KBO_TRADE_CASH_BILLION}억 원입니다. 선수·유망주·지명권 중심으로 패키지를 구성하세요.`,
    };
  }
  if (giveCashBillion > 0 && receiveCashBillion > 0) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: '보내는 현금과 받는 현금을 동시에 설정할 수 없습니다. 순 현금 방향(우리 지급 또는 상대 수취) 중 한쪽만 입력하세요.',
    };
  }

  // 상대 구단 대체 선수 확보 여부 검사 (핵심 포지션 주전을 내보낼 때 대체 선수 부재 시 거래 거절)
  const receiveIdSet = new Set(receivePlayers.map((rp) => rp.id));
  for (const p of receivePlayers) {
    if (p.tradeRequested || p.rosterTier !== '1군' || p.ability < 75) continue;
    const samePosBackups = Object.values(career.players)
      .filter(
        (cand) =>
          cand.teamId === targetTeamId &&
          !receiveIdSet.has(cand.id) &&
          (cand.rosterTier === '1군' || cand.rosterTier === '2군') &&
          !isMilitaryServing(cand.militaryStatus) &&
          (p.role === '투수'
            ? cand.role === '투수' && cand.position === p.position
            : cand.role === '타자' && cand.position === p.position)
      )
      .sort((a, b) => b.ability - a.ability);
    const bestBackup = samePosBackups[0];
    const incomingSamePos = givePlayers.some(
      (gp) => gp.position === p.position && gp.ability >= p.ability - 6
    );
    if (!incomingSamePos && (!bestBackup || bestBackup.ability < p.ability - 10) && ['C', 'SS', 'SP', 'CL'].includes(p.position)) {
      if (giveScore < receiveScore * 1.22) {
        const isFoggedTarget = Boolean(
          extras?.fogOfWarScouting && getScoutedRatingDisplay(career, p, true).isFogged
        );
        return {
          decision: '거절',
          giveScore,
          receiveScore,
          giveMarketScore,
          receiveMarketScore,
          franchiseSymbolicGap,
          giveBreakdowns,
          receiveBreakdowns,
          aiStance,
          reason: isFoggedTarget
            ? `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 ${p.position} 주전 ${p.name} 이적 시 마땅한 대체 선수가 없어 동일 포지션 대체자원 또는 대폭 상향된 패키지를 요구합니다.`
            : `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 ${p.position} 주전 ${p.name}(OVR ${p.ability}) 이적 시 마땅한 대체 선수(최고 백업 OVR ${bestBackup?.ability ?? 0})가 없어 동일 포지션 대체자원 또는 대폭 상향된 패키지를 요구합니다.`,
        };
      }
    }
  }

  const hasFoggedReceive = Boolean(
    extras?.fogOfWarScouting &&
      receivePlayers.some((rp) => getScoutedRatingDisplay(career, rp, true).isFogged)
  );
  const starNamesReceiving = receiveBreakdowns
    .filter((b) => b.homeClubSymbolicPremium > 0)
    .map((b) =>
      hasFoggedReceive
        ? `${b.playerName}(${b.franchiseTier})`
        : `${b.playerName}(${b.franchiseTier} +${b.homeClubSymbolicPremium})`
    );
  const coreNamesReceiving = receivePlayers
    .filter((p) => (isTeamCoreStarter(career, targetTeamId, p) || isYoungCorePlayer(p)) && !p.tradeRequested)
    .map((p) => p.name);
  const requestedReliefNotes = receiveBreakdowns
    .filter((b) => b.tradeRequestRelief > 0)
    .map((b) =>
      hasFoggedReceive
        ? `${b.playerName} 트레이드 요청으로 매각 저항 완화`
        : `${b.playerName} 트레이드 요청으로 매각 저항 완화(-${b.tradeRequestRelief})`
    );

  // 구조적 거래 불가 조건 검사 (트레이드 지수가 높아도 현실 KBO 기준에 어긋나면 거절)
  const maxReceiveMarket = Math.max(0, ...receiveBreakdowns.map((b) => b.skillMarketIndex));
  // 지명권이 포함된 경우 최상위/합산 지명권 가치를 핵심 카드 지표로 환산 (1R ≈ 상위 유망주급)
  const maxGiveMarket = Math.max(
    resolvedGivePicks.length > 0 ? Math.round(pickVal * 0.9) : 0,
    ...giveBreakdowns.map((b) => b.skillMarketIndex)
  );
  // 순수 지명권 교환 시 최상위 1R(예상 전체 1~3순위)을 4~5R 하위 지명권 묶음만으로 가져오는 악용 차단
  const receivingTop3FirstRound = resolvedReceivePicks.some(
    (pk) => pk.round === 1 && projectedDraftSlotForTeam(career, pk.originalTeamId) <= 3
  );
  if (
    givePlayers.length === 0 &&
    receivePlayers.length === 0 &&
    receivingTop3FirstRound &&
    !resolvedGivePicks.some((pk) => pk.round <= 2)
  ) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 최상위 1라운드 지명권(예상 전체 1~3순위)을 하위 라운드 지명권 묶음만으로는 양도할 수 없다며 거절했습니다. 1~2라운드 지명권이나 선수를 포함해 주세요.`,
    };
  }
  const targetHasStarOrYoungCore = receivePlayers.some(
    (p, idx) =>
      (p.ability >= 79 ||
        isYoungCorePlayer(p) ||
        receiveBreakdowns[idx].skillMarketIndex >= 76 ||
        receiveBreakdowns[idx].homeClubSymbolicPremium >= 18) &&
      !p.tradeRequested
  );
  const targetHasStarter = receivePlayers.some(
    (p) => p.rosterTier === '1군' && p.ability >= 74 && !p.tradeRequested
  );

  // (1) 현금 위주 매수 차단: 핵심 주전·차세대 코어 유망주를 현금 비중이 과도한 패키지로 영입 불가
  if (
    (targetHasStarOrYoungCore || targetHasStarter) &&
    cashVal > 0 &&
    cashVal >= Math.max(12, Math.round(giveScore * 0.25)) &&
    maxGiveMarket < maxReceiveMarket * 0.8
  ) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 주전·핵심 유망주를 현금(${cashIncludeBillion}억) 위주의 카드로 매각할 의사가 없다며 단호히 거절했습니다. 동급 선수나 핵심 유망주를 중심에 두세요.`,
    };
  }

  // (2-A) 미검증 2군/저능력 유망주만으로 1군 검증 스타·에이스 영입 차단 (예: 2군 OVR 63 유망주 -> 노시훈/김서훈/안우준)
  // 단, 리빌딩 구단에 1라운드 지명권(또는 지명권 합산 가치 75+)을 핵심 카드로 제시하는 경우는 예외 허용
  const hasPremiumDraftCapitalForRebuild =
    preferYouth && (resolvedGivePicks.some((pk) => pk.round === 1) || pickVal >= 75);
  const allGiveUnproven =
    !hasPremiumDraftCapitalForRebuild &&
    givePlayers.every((p) => p.rosterTier !== '1군' || p.ability < 72);
  const targetHasProvenStarOrAce = receivePlayers.some(
    (p) =>
      !p.tradeRequested &&
      p.rosterTier === '1군' &&
      (p.ability >= 79 || ((p.position === 'SP' || p.pitchRole === '선발') && p.ability >= 77))
  );
  if (allGiveUnproven && targetHasProvenStarOrAce) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 1군 검증 핵심 전력(${coreNamesReceiving.join(', ') || receivePlayers[0].name})을 2군·미검증 유망주 중심의 대가로 내줄 수 없다며 단호히 거절했습니다.`,
    };
  }

  // (2-B) 리그 최정상급 슈퍼스타·국내 에이스 선발(OVR 84+ 또는 30세 이하 OVR 82+ SP) 영입 시 동급 엘리트 중심 카드 필수
  const targetHasGenerationalStar = receivePlayers.some(
    (p) =>
      !p.tradeRequested &&
      (p.ability >= 84 ||
        ((p.position === 'SP' || p.pitchRole === '선발') && p.ability >= 82 && p.age <= 30))
  );
  const giveHasEliteCenterpiece = givePlayers.some(
    (p) =>
      p.rosterTier === '1군' &&
      (p.ability >= 79 || (p.ability >= 76 && p.age <= 24 && p.potential >= 88))
  );
  if (targetHasGenerationalStar && !giveHasEliteCenterpiece) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 리그 최정상급 에이스·슈퍼스타 영입에 걸맞은 1군 엘리트급 핵심 카드가 포함되지 않았다며 거절했습니다.`,
    };
  }

  // (2) 품질 우선 원칙 (Quality over Quantity): 스타·차세대 코어 유망주 영입 시 최소 동급 핵심 카드 필수
  const baseCenterpieceRatio = preferYouth && draftPickRound === 1 ? 0.58 : 0.72;
  const minCenterpieceRatio = isLegendTrade
    ? Math.max(baseCenterpieceRatio, 0.85)
    : isHardPlusTrade
    ? Math.max(baseCenterpieceRatio, 0.79)
    : baseCenterpieceRatio;
  if (isHardPlusTrade) {
    const protectedCoreFranchise = receivePlayers.find(
      (p, idx) =>
        !p.tradeRequested &&
        receiveBreakdowns[idx].homeClubSymbolicPremium >= (isLegendTrade ? 18 : 24) &&
        maxGiveMarket < maxReceiveMarket * (isLegendTrade ? 0.96 : 0.9)
    );
    if (protectedCoreFranchise) {
      return {
        decision: '거절',
        giveScore,
        receiveScore,
        giveMarketScore,
        receiveMarketScore,
        franchiseSymbolicGap,
        giveBreakdowns,
        receiveBreakdowns,
        aiStance,
        reason: `[${diffCfg.label} 현실 트레이드 규정] ${KBO_TEAMS[targetTeamId].shortName} 프런트는 구단 핵심 프랜차이즈(${protectedCoreFranchise.name})를 동급 슈퍼스타 카드 없이 내줄 수 없다며 단호히 거절했습니다.`,
      };
    }
  }
  if (
    targetHasStarOrYoungCore &&
    maxGiveMarket < maxReceiveMarket * minCenterpieceRatio &&
    !(givePlayers.length === 1 && receivePlayers.length === 1 && giveScore >= receiveScore * 1.15)
  ) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 핵심 스타·차세대 주축 선수(${coreNamesReceiving.join(', ') || receivePlayers[0].name})의 대가로 그에 준하는 핵심 카드가 빠져 있다며 거절했습니다. 백업 묶음이나 현금 대신 1군 핵심 주전·최상위 유망주를 중심으로 제안하세요.`,
    };
  }

  // (3) 일반 1군 주전 대상 백업 다수 묶음 차단
  if (
    targetHasStarter &&
    givePlayers.length > receivePlayers.length &&
    maxGiveMarket < maxReceiveMarket * 0.62 &&
    !(preferYouth && draftPickRound === 1)
  ) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 1군 주전 선수를 하위 자원 여러 명(${givePlayers.length}명 묶음)으로 교환할 수 없다며 거절했습니다.`,
    };
  }

  // (4) 구단 기조 불일치 차단:
  // - 리빌딩 구단이 차세대 코어(24세 이하·POT 83+)를 30대 노장 위주로 매각하는 비현실 거래 차단
  if (
    preferYouth &&
    receivePlayers.some((p) => isYoungCorePlayer(p) && !p.tradeRequested) &&
    givePlayers.every((p) => p.age >= 30) &&
    draftPickRound !== 1
  ) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName}[리빌딩]은 미래 핵심 자원(만 24세 이하 유망주)을 30대 베테랑 선수 대가로 내줄 수 없다며 거절했습니다.`,
    };
  }

  // - 우승 도전 구단이 시즌 중 핵심 1군 주전(OVR 77+)을 즉시전력 없는 2군 유망주만으로 매각하는 비현실 거래 차단
  if (
    isContender &&
    career.phase === 'REGULAR_SEASON' &&
    career.gamesPlayed >= 15 &&
    receivePlayers.some((p) => p.rosterTier === '1군' && p.ability >= 77 && !p.tradeRequested) &&
    givePlayers.every((p) => p.rosterTier !== '1군' || p.ability < 72)
  ) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName}[우승도전]은 순위 경쟁 중 1군 주축 전력을 즉시 전력감 없이 유망주·2군 자원으로만 트레이드할 수 없다며 거절했습니다.`,
    };
  }

  const allGiveAreSurplusNonStars =
    givePosNeeds.every((n) => n.isSurplus) &&
    givePlayers.every((p) => p.ability < 83) &&
    draftPickRound !== 1;

  if (targetHasStarter && allGiveAreSurplusNonStars) {
    return {
      decision: '거절',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].shortName} 프런트[${aiStance}]는 이미 포화 상태인 포지션(${givePosNeeds[0]?.label ?? '포지션 중복'})의 선수만 받는 조건으로 1군 주전 선수를 내줄 수 없다며 거절했습니다.`,
    };
  }

  // (5) 직접 순위 경쟁(우승 경쟁팀 간) 및 라이벌 구단 할증
  let rivalryAndContenderTax = 0;
  const taxReasons: string[] = [];
  if (
    isContender &&
    isUserContender &&
    career.phase === 'REGULAR_SEASON' &&
    career.gamesPlayed >= 20 &&
    receivePlayers.some((p) => p.rosterTier === '1군' && p.ability >= 75 && !p.tradeRequested)
  ) {
    rivalryAndContenderTax += 0.14;
    taxReasons.push('우승 경쟁팀 직접 거래 부담');
  }
  const hasHistoricRivalry = Boolean(
    getRivalryEffectProfile(career, career.playerTeamId, targetTeamId)
  );
  if (hasHistoricRivalry && (targetHasStarOrYoungCore || targetHasStarter)) {
    rivalryAndContenderTax += 0.08;
    taxReasons.push('라이벌 구단 이적 부담');
  }

  const diffTol = diffCfg.tradeFairnessTolerance;
  const hardDifficultyCoreTax =
    targetHasStarOrYoungCore || targetHasStarter ? diffCfg.tradeCorePremium : 0;
  if (hardDifficultyCoreTax > 0) {
    taxReasons.push(`${diffCfg.label} 난이도 현실 트레이드 장벽`);
  }
  const acceptThreshold = Math.max(
    1.02,
    Number(((1.08 + rivalryAndContenderTax + hardDifficultyCoreTax) / diffTol).toFixed(2))
  );
  const ratio = giveScore / Math.max(1, receiveScore);

  // 트레이드 지수가 수락 기준선을 근소하게 넘더라도, 핵심 주전/프랜차이즈 매각 시 구단 내부 신중 검토(역제안 전환)
  const givePickKey = resolvedGivePicks.map((p) => `${p.round}-${p.originalTeamId}`).join(',') || '0';
  const recvPickKey = resolvedReceivePicks.map((p) => `${p.round}-${p.originalTeamId}`).join(',') || '0';
  const reluctanceKey = `${career.season}:${career.gamesPlayed}:${targetTeamId}:${givePlayerIds.join(',')}:${receivePlayerIds.join(',')}:${giveCashBillion}:${receiveCashBillion}:${givePickKey}:${recvPickKey}`;
  const reluctanceRoll = deterministicTradeReluctance(career.seed, reluctanceKey);
  const hasProtectedCore = coreNamesReceiving.length > 0 || starNamesReceiving.length > 0;
  const borderlineCoreHoldback =
    hasProtectedCore &&
    ratio >= Math.max(1.0, acceptThreshold) &&
    ratio < acceptThreshold + 0.12 &&
    reluctanceRoll < 0.45;

  if (ratio >= Math.max(1.0, acceptThreshold) && !borderlineCoreHoldback) {
    const needHit = givePosNeeds.find((n) => n.needScore >= 4);
    return {
      decision: '수락',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: `${KBO_TEAMS[targetTeamId].name} 프런트[${aiStance}]가 전력·최근 성적·연봉·포지션 적합성${
        needHit ? `(${needHit.label})` : ''
      }을 종합 검토해 제안을 수락했습니다.${
        requestedReliefNotes.length > 0 ? ` (${requestedReliefNotes.join(', ')})` : ''
      }`,
    };
  }

  // 재협상 역제안 구간 (0.78 이상이거나 핵심 주전 보류 전환 시 구체적 AI 역제안 제공 — 현금은 KBO 10억 상한 내로 제한)
  if (ratio >= 0.78 || borderlineCoreHoldback) {
    const gap = Math.max(8, Math.round(receiveScore * (borderlineCoreHoldback ? acceptThreshold + 0.08 : acceptThreshold) - giveScore));
    const remainingCashRoom = Math.max(0, Number((MAX_KBO_TRADE_CASH_BILLION - cashIncludeBillion).toFixed(1)));
    const extraCash = Number(Math.min(remainingCashRoom, Math.max(1.0, Math.ceil(gap / 4.5))).toFixed(1));
    const suggestedPick: 1 | 2 | 3 = gap >= 32 ? 1 : gap >= 18 ? 2 : 3;

    const extraProspect =
      givePlayerIds.length < 4
        ? Object.values(career.players)
            .filter(
              (p) =>
                p.teamId === career.playerTeamId &&
                p.category === '국내' &&
                !p.userTradeBlocked &&
                !givePlayerIds.includes(p.id) &&
                !p.injury &&
                !isMilitaryServing(p.militaryStatus) &&
                !p.overseasTrainingLocation &&
                (p.signedAsFaSeason ?? 0) < career.season &&
                !evaluateLegendTradeAvailability(career, p).isLegend &&
                !(p.nationalTeamDuty && career.gamesPlayed < p.nationalTeamDuty.endRound) &&
                !isCurrentSeasonRookieTradeProtected(career, p) &&
                p.age <= 24 &&
                p.potential >= 76 &&
                (p.rosterTier === '2군' || p.rosterTier === '1군')
            )
            .sort((a, b) => b.potential - a.potential)[0]
        : undefined;

    const symbolicPrefix =
      starNamesReceiving.length > 0
        ? `프랜차이즈·핵심 가치(${starNamesReceiving.join(', ')})를 고려해 `
        : coreNamesReceiving.length > 0
        ? `핵심 주전·유망주(${coreNamesReceiving.join(', ')}) 이탈 부담을 고려해 `
        : taxReasons.length > 0
        ? `${taxReasons.join('·')}을 고려해 `
        : '';

    const userOwnsSuggestedPick =
      !resolvedGivePicks.some((pk) => pk.round === suggestedPick) &&
      doesTeamOwnUpcomingDraftPick(career, career.playerTeamId, suggestedPick);

    const counterOffer: TradeCounterOffer =
      (preferYouth || targetHasStarOrYoungCore) && userOwnsSuggestedPick
        ? {
            description: `${symbolicPrefix}신인 드래프트 ${suggestedPick}라운드 지명권${
              extraProspect && gap >= 34 ? ` 및 유망주 ${extraProspect.name}(${extraProspect.position})` : ''
            }을 추가 포함하면 트레이드를 수락하겠습니다.`,
            requestedPickRound: suggestedPick,
            requestedPlayerId: extraProspect && gap >= 34 ? extraProspect.id : undefined,
            requestedPlayerName: extraProspect && gap >= 34 ? extraProspect.name : undefined,
            negotiationTip: '역제안 조건을 반영하거나 동급 선수 카드를 추가해 재협상할 수 있습니다.',
          }
        : extraProspect && (gap >= 14 || remainingCashRoom < 1)
        ? {
            description: `${symbolicPrefix}유망주 ${extraProspect.name}(${extraProspect.position}·잠재 ${extraProspect.potential}) 추가${
              extraCash >= 1 && !targetHasStarOrYoungCore ? ` (또는 현금 +${extraCash}억)` : ''
            }를 역제안합니다.`,
            extraCashBillion: extraCash >= 1 && !targetHasStarOrYoungCore ? extraCash : undefined,
            requestedPlayerId: extraProspect.id,
            requestedPlayerName: extraProspect.name,
            requestedPickRound: userOwnsSuggestedPick && gap >= 34 ? suggestedPick : undefined,
            negotiationTip: '역제안 유망주·지명권 조건을 트레이드 구성에 반영해 재협상할 수 있습니다.',
          }
        : {
            description:
              extraCash >= 1
                ? `${symbolicPrefix}현금 +${extraCash}억 원을 추가 포함하면 트레이드를 최종 승인하겠습니다.`
                : `${symbolicPrefix}1군 즉시전력 또는 상위 지명권을 추가 보강해 주세요.`,
            extraCashBillion: extraCash >= 1 ? extraCash : undefined,
            requestedPickRound: extraCash < 1 && userOwnsSuggestedPick ? suggestedPick : undefined,
            negotiationTip: '역제안 조건을 반영하거나 다른 유망주/지명권으로 보강해 재협상할 수 있습니다.',
          };

    return {
      decision: '조건부',
      giveScore,
      receiveScore,
      giveMarketScore,
      receiveMarketScore,
      franchiseSymbolicGap,
      giveBreakdowns,
      receiveBreakdowns,
      aiStance,
      reason: borderlineCoreHoldback
        ? `${KBO_TEAMS[targetTeamId].shortName}[${aiStance}]는 조건이 근접했으나 핵심 자원 보호${
            taxReasons.length > 0 ? `(${taxReasons.join('·')})` : ''
          } 방침에 따라 추가 조건을 역제안했습니다.`
        : hasFoggedReceive
        ? `${KBO_TEAMS[targetTeamId].shortName}[${aiStance}]가 역제안을 보냈습니다 (상대 미정찰${
            franchiseSymbolicGap > 0 ? ' · 구단 보호 가치 반영' : ''
          }${taxReasons.length > 0 ? ` · ${taxReasons.join(', ')}` : ''}).`
        : `${KBO_TEAMS[targetTeamId].shortName}[${aiStance}]가 역제안을 보냈습니다 (제시 ${giveScore} vs 요구 ${receiveScore}${
            franchiseSymbolicGap > 0 ? ` · 구단 보호 가치 +${franchiseSymbolicGap} 반영` : ''
          }${taxReasons.length > 0 ? ` · ${taxReasons.join(', ')}` : ''}).`,
      counterOffer,
    };
  }

  return {
    decision: '거절',
    giveScore,
    receiveScore,
    giveMarketScore,
    receiveMarketScore,
    franchiseSymbolicGap,
    giveBreakdowns,
    receiveBreakdowns,
    aiStance,
    reason: hasFoggedReceive
      ? `${KBO_TEAMS[targetTeamId].name}[${aiStance}]가 전력·포지션 필요도 및 핵심 자원 가치 대비 대가 부족(상대 미정찰${
          starNamesReceiving.length > 0 ? ` · ${starNamesReceiving.join(', ')}` : ''
        }${taxReasons.length > 0 ? ` · ${taxReasons.join(', ')}` : ''})으로 협상을 거절했습니다.`
      : `${KBO_TEAMS[targetTeamId].name}[${aiStance}]가 전력·포지션 필요도 및 핵심 자원 가치 대비 대가 부족(제시 ${giveScore} vs 요구 ${receiveScore}${
          starNamesReceiving.length > 0 ? ` · ${starNamesReceiving.join(', ')}` : ''
        }${taxReasons.length > 0 ? ` · ${taxReasons.join(', ')}` : ''})으로 협상을 거절했습니다.`,
  };
}

/**
 * 현재 선택된 트레이드 선수·지명권 조합에서 양 구단 가치 균형을 맞추는 최적 현금 조정액(지급 또는 수취)을 산출합니다.
 */
export function computeSuggestedTradeCashAdjustment(
  career: CareerSave,
  targetTeamId: TeamId,
  givePlayerIds: string[],
  receivePlayerIds: string[],
  giveDraftPickRound?: 1 | 2 | 3 | null,
  receiveDraftPickRound?: 1 | 2 | 3 | null,
  options?: {
    fogOfWarScouting?: boolean;
    giveDraftPicks?: TradeDraftPickAsset[];
    receiveDraftPicks?: TradeDraftPickAsset[];
  }
): {
  giveCashBillion: number;
  receiveCashBillion: number;
  accepted: boolean;
  message: string;
} {
  const hasBothPicks =
    (Boolean(giveDraftPickRound) || (options?.giveDraftPicks?.length ?? 0) > 0) &&
    (Boolean(receiveDraftPickRound) || (options?.receiveDraftPicks?.length ?? 0) > 0);
  if (givePlayerIds.length + receivePlayerIds.length === 0 && !hasBothPicks) {
    return {
      giveCashBillion: 0,
      receiveCashBillion: 0,
      accepted: false,
      message: '트레이드할 선수 또는 양 구단 지명권을 먼저 선택해야 현금 자동 조정이 가능합니다.',
    };
  }

  const base = evaluateTradeProposal(
    career,
    targetTeamId,
    givePlayerIds,
    receivePlayerIds,
    0,
    giveDraftPickRound,
    {
      receiveCashBillion: 0,
      receiveDraftPickRound,
      giveDraftPicks: options?.giveDraftPicks,
      receiveDraftPicks: options?.receiveDraftPicks,
      fogOfWarScouting: options?.fogOfWarScouting,
    }
  );

  // 1) 이미 수락 가능한 경우: 상대 구단으로부터 받을 수 있는 최대 현금 탐색 (0.5억 단위)
  if (base.decision === '수락') {
    let bestReceive = 0;
    for (let cash = MAX_KBO_TRADE_CASH_BILLION; cash >= 0.5; cash = Number((cash - 0.5).toFixed(1))) {
      const test = evaluateTradeProposal(
        career,
        targetTeamId,
        givePlayerIds,
        receivePlayerIds,
        0,
        giveDraftPickRound,
        {
          receiveCashBillion: cash,
          receiveDraftPickRound,
          giveDraftPicks: options?.giveDraftPicks,
          receiveDraftPicks: options?.receiveDraftPicks,
        }
      );
      if (test.decision === '수락') {
        bestReceive = cash;
        break;
      }
    }
    if (bestReceive > 0) {
      return {
        giveCashBillion: 0,
        receiveCashBillion: bestReceive,
        accepted: true,
        message: `${KBO_TEAMS[targetTeamId].shortName}로부터 트레이드 현금 +${bestReceive.toFixed(1)}억 원 수취 조건으로 균형을 맞췄습니다.`,
      };
    }
    return {
      giveCashBillion: 0,
      receiveCashBillion: 0,
      accepted: true,
      message: '현금 이동 없이도 이미 양 구단 가치가 균형을 이루고 있습니다.',
    };
  }

  // 2) 가치 부족 시: 우리 구단 추가 현금 지급(0.5억~10억)으로 성사되는 최소 금액 탐색
  for (let cash = 0.5; cash <= MAX_KBO_TRADE_CASH_BILLION; cash = Number((cash + 0.5).toFixed(1))) {
    const test = evaluateTradeProposal(
      career,
      targetTeamId,
      givePlayerIds,
      receivePlayerIds,
      cash,
      giveDraftPickRound,
      {
        receiveCashBillion: 0,
        receiveDraftPickRound,
        giveDraftPicks: options?.giveDraftPicks,
        receiveDraftPicks: options?.receiveDraftPicks,
      }
    );
    if (test.decision === '수락') {
      return {
        giveCashBillion: cash,
        receiveCashBillion: 0,
        accepted: true,
        message: `우리 구단 현금 ${cash.toFixed(1)}억 원 지급 조건으로 성사 가능선까지 자동 조정했습니다.`,
      };
    }
  }

  // 3) 10억 이내 현금만으로 성사가 어려운 경우: 최대 현금 또는 격차 기반 현실 조정액 제안
  const gap = Math.max(0, base.receiveScore - base.giveScore);
  const suggestedGive = gap > 0 ? Math.min(MAX_KBO_TRADE_CASH_BILLION, Math.max(0.5, Math.round((gap / 4.5) * 2) / 2)) : 0;
  const hasFoggedTarget = Boolean(
    options?.fogOfWarScouting &&
      receivePlayerIds.some((id) => {
        const pl = career.players[id];
        return pl && getScoutedRatingDisplay(career, pl, true).isFogged;
      })
  );
  return {
    giveCashBillion: suggestedGive,
    receiveCashBillion: 0,
    accepted: false,
    message:
      suggestedGive > 0
        ? hasFoggedTarget
          ? `우리 구단 현금 ${suggestedGive.toFixed(1)}억 원으로 1차 조정했으나, 가치 격차(상대 미정찰)로 선수·지명권 추가 보강이 필요합니다.`
          : `우리 구단 현금 ${suggestedGive.toFixed(1)}억 원으로 1차 조정했으나, 가치 격차(제시 ${base.giveScore} vs 요구 ${base.receiveScore})로 선수·지명권 추가 보강이 필요합니다.`
        : base.reason,
  };
}

export function executeTradeProposal(
  career: CareerSave,
  targetTeamId: TeamId,
  givePlayerIds: string[],
  receivePlayerIds: string[],
  cashIncludeBillion = 0,
  draftPickRound?: 1 | 2 | 3 | null,
  forceAcceptCounter = false,
  extras?: TradeExtraAssets
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const sidesProblem = describeTradeSidesProblem(givePlayerIds, receivePlayerIds, cashIncludeBillion, draftPickRound, extras);
  if (sidesProblem) {
    throw new Error(sidesProblem);
  }
  if (givePlayerIds.length > 4 || receivePlayerIds.length > 4) {
    throw new Error('단일 트레이드에서 구단당 4명을 초과하는 거래는 허용되지 않습니다.');
  }

  // 역제안 수락(forceAcceptCounter) 경로에서도 KBO 규정·현금 상한·지명권 소유·레전드 보호는 반드시 재검증
  const receiveDraftPickRound = extras?.receiveDraftPickRound ?? null;
  const resolvedGivePicks = resolveSideDraftPicks(
    career,
    career.playerTeamId,
    draftPickRound,
    extras?.giveDraftPicks
  );
  const resolvedReceivePicks = resolveSideDraftPicks(
    career,
    targetTeamId,
    receiveDraftPickRound,
    extras?.receiveDraftPicks
  );
  const compliance = validateTradeCompliance(career, {
    targetTeamId,
    myPlayerIds: givePlayerIds,
    theirPlayerIds: receivePlayerIds,
    draftPickRound,
    receiveDraftPickRound,
    giveDraftPicks: extras?.giveDraftPicks?.length ? extras.giveDraftPicks : undefined,
    receiveDraftPicks: extras?.receiveDraftPicks?.length ? extras.receiveDraftPicks : undefined,
  });
  if (!compliance.valid) {
    throw new Error(compliance.reason ?? 'KBO 트레이드 승인 규정에 위배되어 거래가 차단되었습니다.');
  }
  const giveCashBillion = Math.max(0, Number((cashIncludeBillion || 0).toFixed(1)));
  const receiveCashBillion = Math.max(0, Number((extras?.receiveCashBillion || 0).toFixed(1)));

  if (giveCashBillion > MAX_KBO_TRADE_CASH_BILLION || receiveCashBillion > MAX_KBO_TRADE_CASH_BILLION) {
    throw new Error(
      `KBO 현실 트레이드 기준상 단일 트레이드 현금 포함 한도는 최대 ${MAX_KBO_TRADE_CASH_BILLION}억 원입니다.`
    );
  }
  if (giveCashBillion > 0 && receiveCashBillion > 0) {
    throw new Error('보내는 현금과 받는 현금은 동시에 지정할 수 없습니다. 순 현금 방향 한쪽만 입력해 주세요.');
  }
  for (const pid of [...givePlayerIds, ...receivePlayerIds]) {
    const p = career.players[pid];
    if (!p) continue;
    const legendGate = evaluateLegendTradeAvailability(career, p, {
      ownerInitiated: p.teamId === career.playerTeamId,
    });
    if (legendGate.isLegend && !legendGate.available) {
      throw new Error(legendGate.reason);
    }
  }

  const evalRes = evaluateTradeProposal(
    career,
    targetTeamId,
    givePlayerIds,
    receivePlayerIds,
    giveCashBillion,
    draftPickRound,
    {
      receiveCashBillion,
      receiveDraftPickRound,
      giveDraftPicks: extras?.giveDraftPicks,
      receiveDraftPicks: extras?.receiveDraftPicks,
    }
  );
  if (evalRes.decision !== '수락' && !forceAcceptCounter) {
    throw new Error(evalRes.reason);
  }

  if (
    giveCashBillion > 0 &&
    career.finances.cashBalanceBillion !== null &&
    giveCashBillion > career.finances.cashBalanceBillion
  ) {
    throw new Error(`트레이드 현금 조건(${giveCashBillion}억) 대비 보유 자금이 부족합니다.`);
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);
  const myTeam = next.playerTeamId;

  const uniformChangeLogs: string[] = [];
  const tradeSeason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season
      ? next.season + 1
      : next.season;
  const movePlayer = (pid: string, fromTeam: TeamId, toTeam: TeamId) => {
    const p = next.players[pid];
    if (!p) return;

    // 프랜차이즈 스타 이적 시 팬 만족도 · 구단 평판 · 라이벌 이적 특보 이벤트 적용 (소속 변경 전 평가!)
    applyFranchiseStarTransferConsequencesInPlace(next, p, fromTeam, toTeam, '트레이드');

    // 기존 계약(contract) 및 누적/시즌 기록(stats, careerStats)은 단장 승인 트레이드 시 100% 그대로 유지!
    const tradeDateIso = getCurrentCareerDate(next).isoDate;
    const oldNum = p.uniformNumber;
    p.teamId = toTeam;
    p.clubTenureSeasons = 1;
    p.acquiredRound = next.gamesPlayed;
    p.acquiredSeason = tradeSeason;
    resetPlayerDissatisfactionOnTransferInPlace(next, p, '트레이드');
    appendPlayerTeamHistoryInPlace(p, toTeam, tradeSeason, `${fromTeam}→${toTeam} 트레이드`, {
      transferDate: tradeDateIso,
      moveType: '트레이드',
      fromTeamId: fromTeam,
    });

    // 기존 구단에서 샐러리캡 프랜차이즈 예외 선수로 지정되어 있었다면 자동 해제 (별도 관리 정합성 유지)
    if (next.competitiveBalance?.clubs?.[fromTeam]?.exceptionPlayerId === pid) {
      next.competitiveBalance.clubs[fromTeam].exceptionPlayerId = null;
    }
    if (next.pendingFaProtection?.protectedIds?.includes(pid)) {
      next.pendingFaProtection.protectedIds = next.pendingFaProtection.protectedIds.filter((id) => id !== pid);
    }
    prunePlayerFromPendingFaCompensationPicksInPlace(next, pid);
    p.userTradeBlocked = undefined;

    const assignedNum = reassignNonConflictingUniformNumber(next, p, toTeam);
    if (oldNum !== undefined && assignedNum !== oldNum) {
      uniformChangeLogs.push(`${p.name} #${oldNum}→#${assignedNum}`);
    }
    next.teams[fromTeam].lineupOrder = next.teams[fromTeam].lineupOrder.filter((id) => id !== pid);
    next.teams[fromTeam].benchOrder = next.teams[fromTeam].benchOrder.filter((id) => id !== pid);
    next.teams[fromTeam].rotationOrder = next.teams[fromTeam].rotationOrder.filter((id) => id !== pid);
    next.teams[fromTeam].bullpenOrder = next.teams[fromTeam].bullpenOrder.filter((id) => id !== pid);
    if (next.teams[fromTeam].lineupPositions) delete next.teams[fromTeam].lineupPositions[pid];
    cancelActiveMlbPostingsForPlayerInPlace(
      next,
      pid,
      '트레이드 이적으로 인해 진행 중이던 APB 포스팅 공시가 자동 취소되었습니다.'
    );

    if (p.rosterTier === '1군') {
      // 양 구단 이탈을 먼저 완료한 뒤 목적지 1군 정원을 판정하기 위해 임시 2군 표시 후 일괄 배치
      p.rosterTier = '2군';
      p.gameDayActive = false;
      incomingFirstTeamQueue.push({ pid, toTeam, ability: p.ability });
    }
  };

  const incomingFirstTeamQueue: Array<{ pid: string; toTeam: TeamId; ability: number }> = [];
  givePlayerIds.forEach((pid) => movePlayer(pid, myTeam, targetTeamId));
  receivePlayerIds.forEach((pid) => movePlayer(pid, targetTeamId, myTeam));

  const tLimits = getKboFirstTeamRosterLimits(next);
  incomingFirstTeamQueue
    .sort((a, b) => b.ability - a.ability)
    .forEach(({ pid, toTeam }) => {
      const p = next.players[pid];
      if (!p || p.teamId !== toTeam) return;
      const curTo1st = Object.values(next.players).filter(
        (pl) => pl.teamId === toTeam && pl.rosterTier === '1군' && pl.id !== pid
      );
      if (curTo1st.length >= tLimits.maxRegistered) {
        p.rosterTier = '2군';
        p.gameDayActive = false;
      } else {
        p.rosterTier = '1군';
        // 트레이드 영입 1군 선수는 출장 정원이 가득 차도 같은 역할 비주전 1명과 교체해 바로 출장 가능하게 함
        if (!p.injury) {
          freeGameDayActiveSlotInPlace(next, toTeam, pid, tLimits.maxGameDayActive);
        }
        const activeCnt = curTo1st.filter((pl) => pl.gameDayActive).length;
        p.gameDayActive = !p.injury && activeCnt < tLimits.maxGameDayActive;
        if (p.role === '투수') {
          if (p.pitchRole === '선발' && next.teams[toTeam].rotationOrder.length < 5) {
            next.teams[toTeam].rotationOrder.push(pid);
          } else {
            next.teams[toTeam].bullpenOrder.push(pid);
          }
        } else {
          next.teams[toTeam].benchOrder.push(pid);
        }
      }
    });
  const refillTeamActiveCoreAfterTradeInPlace = (tid: TeamId) => {
    const team = next.teams[tid];
    if (!team) return;
    const cur1st = Object.values(next.players).filter(
      (pl) => pl.teamId === tid && pl.rosterTier === '1군'
    );
    let cur1stCount = cur1st.length;
    let curActiveCount = cur1st.filter((pl) => pl.gameDayActive).length;

    // 1) 타순 9명 미만이면 1군 벤치 → 부족 시 2군에서 자동 충원
    if (team.lineupOrder.length < 9) {
      const bench1 = Object.values(next.players)
        .filter(
          (pl) =>
            pl.teamId === tid &&
            pl.role === '타자' &&
            pl.rosterTier === '1군' &&
            !pl.injury &&
            !isMilitaryServing(pl.militaryStatus) &&
            !team.lineupOrder.includes(pl.id)
        )
        .sort((a, b) => b.ability - a.ability);
      for (const b of bench1) {
        if (team.lineupOrder.length >= 9) break;
        team.lineupOrder.push(b.id);
        team.benchOrder = team.benchOrder.filter((id) => id !== b.id);
        team.lineupPositions[b.id] = b.position;
      }
    }
    if (team.lineupOrder.length < 9) {
      const farmBatters = Object.values(next.players)
        .filter(
          (pl) =>
            pl.teamId === tid &&
            pl.role === '타자' &&
            pl.rosterTier === '2군' &&
            !pl.injury &&
            !isMilitaryServing(pl.militaryStatus) &&
            !pl.overseasTrainingLocation &&
            !team.lineupOrder.includes(pl.id)
        )
        .sort((a, b) => b.ability - a.ability);
      for (const fb of farmBatters) {
        if (team.lineupOrder.length >= 9) break;
        if (cur1stCount >= tLimits.maxRegistered) {
          const demoteForSlot = Object.values(next.players)
            .filter(
              (pl) =>
                pl.teamId === tid &&
                pl.rosterTier === '1군' &&
                !team.lineupOrder.includes(pl.id) &&
                !team.rotationOrder.includes(pl.id)
            )
            .sort((a, b) => a.ability - b.ability)[0];
          if (!demoteForSlot) break;
          demoteForSlot.rosterTier = '2군';
          if (demoteForSlot.gameDayActive) curActiveCount = Math.max(0, curActiveCount - 1);
          demoteForSlot.gameDayActive = false;
          team.benchOrder = team.benchOrder.filter((id) => id !== demoteForSlot.id);
          team.bullpenOrder = team.bullpenOrder.filter((id) => id !== demoteForSlot.id);
          cur1stCount = Math.max(0, cur1stCount - 1);
        }
        fb.rosterTier = '1군';
        fb.gameDayActive = curActiveCount < tLimits.maxGameDayActive;
        cur1stCount++;
        if (fb.gameDayActive) curActiveCount++;
        team.lineupOrder.push(fb.id);
        team.lineupPositions[fb.id] = fb.position;
      }
    }

    // 2) 선발 로테이션 공백(0명) 방지: 1군 불펜/선발 → 부족 시 2군 투수 충원
    if (team.rotationOrder.length === 0) {
      const firstSp = Object.values(next.players)
        .filter(
          (pl) =>
            pl.teamId === tid &&
            pl.role === '투수' &&
            pl.rosterTier === '1군' &&
            !pl.injury &&
            !isMilitaryServing(pl.militaryStatus)
        )
        .sort((a, b) => (b.position === 'SP' ? 1 : 0) - (a.position === 'SP' ? 1 : 0) || b.ability - a.ability)[0];
      if (firstSp) {
        team.bullpenOrder = team.bullpenOrder.filter((id) => id !== firstSp.id);
        team.rotationOrder.push(firstSp.id);
      } else if (cur1stCount < tLimits.maxRegistered) {
        const farmSp = Object.values(next.players)
          .filter(
            (pl) =>
              pl.teamId === tid &&
              pl.role === '투수' &&
              pl.rosterTier === '2군' &&
              !pl.injury &&
              !isMilitaryServing(pl.militaryStatus) &&
              !pl.overseasTrainingLocation
          )
          .sort((a, b) => (b.position === 'SP' ? 1 : 0) - (a.position === 'SP' ? 1 : 0) || b.ability - a.ability)[0];
        if (farmSp) {
          farmSp.rosterTier = '1군';
          farmSp.gameDayActive = curActiveCount < tLimits.maxGameDayActive;
          team.rotationOrder.push(farmSp.id);
        }
      }
    }
    reconcileTeamLineupPositionsInPlace(next, tid);
  };
  refillTeamActiveCoreAfterTradeInPlace(myTeam);
  refillTeamActiveCoreAfterTradeInPlace(targetTeamId);
  // 다대일 트레이드로 AI 상대 구단의 정식선수(1군+2군)가 68명 초과 시 비영입 2군 최하위 국내 자원 육성 전환
  const tradedInTargetSet = new Set(givePlayerIds);
  const aiOfficial = Object.values(next.players).filter(
    (pl) =>
      pl.teamId === targetTeamId &&
      (pl.rosterTier === '1군' || pl.rosterTier === '2군') &&
      !isMilitaryServing(pl.militaryStatus)
  );
  if (aiOfficial.length > 68) {
    const aiOverflow = aiOfficial.length - 68;
    const demoteCandidates = aiOfficial
      .filter((pl) => pl.rosterTier === '2군' && pl.category === '국내' && !tradedInTargetSet.has(pl.id))
      .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4));
    for (const dp of demoteCandidates.slice(0, aiOverflow)) {
      dp.rosterTier = '육성';
      dp.gameDayActive = false;
      reassignNonConflictingUniformNumber(next, dp, targetTeamId);
    }
  }

  if (giveCashBillion > 0) {
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - giveCashBillion).toFixed(2));
      next.finances.krwCashPaidBillion = Number((next.finances.krwCashPaidBillion + giveCashBillion).toFixed(2));
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + giveCashBillion).toFixed(2));
    } else {
      next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + giveCashBillion).toFixed(2));
      next.finances.obligations.push({
        id: `ob-trade-cash-${Date.now()}`,
        label: `${KBO_TEAMS[targetTeamId].shortName} 트레이드 현금 조건`,
        currency: 'KRW',
        amount: giveCashBillion,
        paidAmount: 0,
      });
    }
    adjustAiClubFinancesInPlace(next, targetTeamId, giveCashBillion);
  }
  if (receiveCashBillion > 0) {
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion + receiveCashBillion).toFixed(2));
      if (next.finances.cashBalanceBillion >= 0) {
        next.finances.spendingFrozenReason = null;
        next.finances.cumulativeDeficitBillion = 0;
      }
    }
    next.finances.seasonRevenueBillion = Number((next.finances.seasonRevenueBillion + receiveCashBillion).toFixed(2));
    adjustAiClubFinancesInPlace(next, targetTeamId, -receiveCashBillion);
  }

  const today = getCurrentCareerDate(next).isoDate;
  if (receiveCashBillion > 0) {
    autoSettleUnpaidObligationsInPlace(next, { dateIso: today });
  }
  // 전체 구단 영입 현황 기록 (트레이드 양 구단 확정 영입 모두 기록 · 중복 방지)
  const tradeBatchTag = `${next.season}-${next.gamesPlayed}-${myTeam}-${targetTeamId}`;
  for (const pid of givePlayerIds) {
    const p = next.players[pid];
    if (!p) continue;
    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `trade-${tradeBatchTag}-${pid}-${targetTeamId}`,
        season: tradeSeason,
        date: today,
        category: '트레이드',
        playerId: pid,
        playerName: p.name,
        position: p.position,
        previousTeamLabel: KBO_TEAMS[myTeam].shortName,
        acquiringTeamId: targetTeamId,
        contractAmountLabel: `기존 계약 승계 (연 ${p.contract.annualSalary}억)`,
        note: `${KBO_TEAMS[myTeam].shortName}↔${KBO_TEAMS[targetTeamId].shortName} 트레이드`,
      },
      { pushNewsAlert: false }
    );
  }
  for (const pid of receivePlayerIds) {
    const p = next.players[pid];
    if (!p) continue;
    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `trade-${tradeBatchTag}-${pid}-${myTeam}`,
        season: tradeSeason,
        date: today,
        category: '트레이드',
        playerId: pid,
        playerName: p.name,
        position: p.position,
        previousTeamLabel: KBO_TEAMS[targetTeamId].shortName,
        acquiringTeamId: myTeam,
        contractAmountLabel: `기존 계약 승계 (연 ${p.contract.annualSalary}억)`,
        note: `${KBO_TEAMS[myTeam].shortName}↔${KBO_TEAMS[targetTeamId].shortName} 트레이드`,
      },
      { pushNewsAlert: false }
    );
  }
  // 지명권 포함 트레이드 시 양방향 다중·타팀 지명권 출처 일괄 기록 (#13)
  for (const pk of resolvedGivePicks) {
    recordDraftPickTradeInPlace(next, pk.round, myTeam, targetTeamId, today, pk.originalTeamId);
  }
  for (const pk of resolvedReceivePicks) {
    recordDraftPickTradeInPlace(next, pk.round, targetTeamId, myTeam, today, pk.originalTeamId);
  }
  syncActingCaptainInPlace(next, myTeam, true);
  syncActingCaptainInPlace(next, targetTeamId, false);

  // 이적된 선수는 트레이드 블록 및 기존 대기 오퍼에서 즉시 정리
  const movedSet = new Set([...givePlayerIds, ...receivePlayerIds]);
  if (next.tradeBlock?.playerIds?.length) {
    next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => !movedSet.has(id));
  }
  for (const other of next.incomingTradeOffers ?? []) {
    if (other.status === '대기') {
      if (
        other.requestPlayerIds.some((id) => movedSet.has(id)) ||
        other.offerPlayerIds.some((id) => movedSet.has(id))
      ) {
        other.status = '만료';
      }
    }
  }

  const myShort = KBO_TEAMS[myTeam].shortName;
  const targetShort = KBO_TEAMS[targetTeamId].shortName;
  const givePickLabels = resolvedGivePicks.map((pk) => formatDraftPickAssetLabel(pk, myTeam));
  const receivePickLabels = resolvedReceivePicks.map((pk) => formatDraftPickAssetLabel(pk, targetTeamId));
  const givePlayerNames = givePlayerIds.map((id) => career.players[id]?.name).filter(Boolean).join('·');
  const recPlayerNames = receivePlayerIds.map((id) => career.players[id]?.name).filter(Boolean).join('·');
  const giveNames =
    givePlayerNames || (givePickLabels.length > 0 ? `지명권(${givePickLabels.join(', ')})` : '현금');
  const recNames =
    recPlayerNames || (receivePickLabels.length > 0 ? `지명권(${receivePickLabels.join(', ')})` : '현금');
  const extraSummary = [
    giveCashBillion > 0 ? `${myShort}→${targetShort} 현금 ${giveCashBillion.toFixed(1)}억 지급` : '',
    receiveCashBillion > 0 ? `${targetShort}→${myShort} 현금 +${receiveCashBillion.toFixed(1)}억 수취` : '',
    givePickLabels.length > 0 ? `${myShort} 지명권 양도(${givePickLabels.join(', ')})` : '',
    receivePickLabels.length > 0 ? `${targetShort} 지명권 수취(${receivePickLabels.join(', ')})` : '',
    uniformChangeLogs.length > 0 ? `등번호 자동 변경: ${uniformChangeLogs.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const recTop = Math.max(0, ...receivePlayerIds.map((id) => career.players[id]?.ability ?? 70));
  if (recTop >= 80) {
    next.teams[myTeam].fanSentiment = Math.min(100, (next.teams[myTeam].fanSentiment ?? 65) + 4);
  }
  const hasPlayersMoved = givePlayerIds.length + receivePlayerIds.length > 0;
  next.transactionLogs.unshift({
    id: `tx-trade-${Date.now()}`,
    date: today,
    type: '트레이드',
    teamId: myTeam,
    summary: hasPlayersMoved
      ? `${myTeam} ↔ ${targetTeamId} 트레이드 성사: ${recNames} 영입 / ${giveNames} 이적`
      : `${myTeam} ↔ ${targetTeamId} 지명권 트레이드 성사: ${recNames} 획득 / ${giveNames} 양도`,
    detail: `${extraSummary || '현금·지명권 이동 없음'}${hasPlayersMoved ? ' · 기존 계약·기록 100% 승계' : ''}`,
  });

  const movedPeakOvr = Math.max(
    recTop,
    ...givePlayerIds.map((id) => career.players[id]?.ability ?? 70)
  );
  const isBlockbusterTrade =
    movedPeakOvr >= 78 ||
    resolvedGivePicks.some((pk) => pk.round === 1) ||
    resolvedReceivePicks.some((pk) => pk.round === 1);
  if (isBlockbusterTrade) {
    queueMediaInterviewInPlace(next, 'BLOCKBUSTER_TRADE', {
      partnerTeamName: KBO_TEAMS[targetTeamId]?.name ?? targetTeamId,
      playerName: recNames || giveNames,
    });
  }
  pushNews(next, {
    date: today,
    category: '이적·계약',
    eventType: isBlockbusterTrade ? 'BLOCKBUSTER_TRADE' : 'TRADE',
    importance: isBlockbusterTrade ? 'special' : 'major',
    headline: hasPlayersMoved
      ? `[트레이드 성사] ${myShort} ${recNames} 영입 ↔ ${targetShort} ${giveNames}`
      : `[지명권 트레이드] ${myShort} ${recNames} ↔ ${targetShort} ${giveNames}`,
    body: hasPlayersMoved
      ? `양 구단 단장 협상 끝에 빅딜이 타결되었습니다. 이적 선수들의 기존 계약 조건과 통산·시즌 기록은 그대로 승계됩니다.${extraSummary ? ` (추가 조건: ${extraSummary})` : ''}`
      : `양 구단 단장 협상 끝에 차기 신인 드래프트 지명권 교환 트레이드가 타결되었습니다.${extraSummary ? ` (${extraSummary})` : ''}`,
    teamId: myTeam,
    secondaryTeamId: targetTeamId,
    fromTeamId: targetTeamId,
    toTeamId: myTeam,
    articleTeamId: myTeam,
    playerId: receivePlayerIds[0] ?? givePlayerIds[0],
    isHighlight: true,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

function getActiveDraftSlot(ds: CareerSave['draftState']): {
  teamId: TeamId;
  round: number;
  pickInRound: number;
  notation: string;
  slotIndex: number;
  totalSlots: number;
} | null {
  if (ds.completed) return null;
  if (Array.isArray(ds.pickSchedule) && ds.pickSchedule.length > 0) {
    const idx = ds.currentSlotIndex ?? ds.picks.length + (ds.unusedPickCount ?? 0);
    if (idx >= ds.pickSchedule.length) return null;
    const slot = ds.pickSchedule[idx];
    const teamId =
      slot.kind === 'REGULAR'
        ? getDraftPickingTeamForSlot(ds, slot.round, slot.pickInRound)
        : slot.teamId;
    return {
      teamId,
      round: slot.round,
      pickInRound: slot.pickInRound,
      notation: slot.pickNotation,
      slotIndex: slot.slotIndex,
      totalSlots: ds.pickSchedule.length,
    };
  }
  const teamCount = Math.max(10, ds.draftOrder?.length || 10);
  if (ds.currentRound > 11) return null;
  const teamId = getDraftPickingTeamForSlot(ds, ds.currentRound, ds.currentPickInRound);
  return {
    teamId,
    round: ds.currentRound,
    pickInRound: ds.currentPickInRound,
    notation: `${ds.currentRound}R ${ds.currentPickInRound}순위`,
    slotIndex: (ds.currentRound - 1) * teamCount + ds.currentPickInRound,
    totalSlots: 11 * teamCount,
  };
}

function addDraftedCandidateToCareer(
  next: CareerSave,
  teamId: TeamId,
  candId: number,
  round: number,
  pickInRound: number,
  notationOverride?: string
): boolean {
  const ds = next.draftState;
  const cand = ds.candidates.find((c) => c.id === candId && !c.draftedBy);
  if (!cand) return false;

  // 영구 고유 ID 기반 중복 지명 방지 (지명권 소모 없이 false 반환)
  const permId = cand.permanentId ?? allocatePermanentPlayerId(next, 'KBO-AMA');
  cand.permanentId = permId;
  const alreadyDraftedPerm = Object.values(next.players).some(
    (p) => p.permanentId === permId && p.rosterTier !== '해외이적'
  );
  if (alreadyDraftedPerm) {
    cand.draftedBy = teamId;
    return false;
  }

  const notation = notationOverride ?? `${round}R ${pickInRound}순위`;
  const isSpecialSlot = round <= 0 || round > 11;
  const draftDate = `${next.season}-09-15`;
  cand.draftedBy = teamId;
  cand.pickNotation = notation;

  const baseSlotOrder = round === 1 && ds.round1DraftOrder ? ds.round1DraftOrder : ds.draftOrder;
  const origTeam = isSpecialSlot ? teamId : (baseSlotOrder[pickInRound - 1] ?? teamId);
  const provSlot = isSpecialSlot
    ? undefined
    : (ds.pickProvenance ?? []).find(
        (p) => p.round === round && p.originalTeamId === origTeam
      );

  ds.picks.push({
    round,
    pickInRound,
    pickNotation: notation,
    teamId,
    originalTeamId: provSlot?.originalTeamId ?? origTeam,
    acquiredViaTradeNote: provSlot?.acquiredViaTradeNote,
    candidateId: cand.id,
    playerName: cand.name,
    position: cand.position,
    ability: cand.ability,
    potential: cand.potential,
    signingBonusBillion: cand.signingBonusBillion,
  });

  const pid = `${teamId}-신인-${ds.season}-${cand.id}`;
  const draftTeamCount = Math.max(10, ds.draftOrder?.length || 10);
  const overallPick =
    Array.isArray(ds.pickSchedule) && ds.pickSchedule.length > 0
      ? ds.picks.length
      : (Math.max(1, round) - 1) * draftTeamCount + pickInRound;
  const isFirstRounder = round <= 1;
  const candBirthYear = cand.birthYear ?? ds.season - cand.age;
  const candBirthDate = cand.birthDate ?? null;
  const candResolvedAge = resolveAgeAtDate(
    { birthDate: candBirthDate, birthYear: candBirthYear, age: cand.age },
    next.currentDate ?? `${ds.season}-01-01`
  );
  const shouldDeferUntilSeasonEnd =
    (next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON') && ds.season > next.season;

  const acquisitionLabel = isSpecialSlot
    ? `${ds.season} ${notation} (전체 ${overallPick}번)${cand.isOverseasReturnee ? ' · 해외파복귀' : ''}`
    : `${ds.season} ${round}R 전체 ${overallPick}번 (${notation})${cand.isOverseasReturnee ? ' · 해외파복귀' : ''}`;

  const resolvedCandHand = resolveCandidateHandedness(cand);
  const draftedPlayer: Player = {
    id: pid,
    originType: cand.isOverseasReturnee ? 'real' : 'virtual',
    permanentId: permId,
    birthYear: candBirthYear,
    birthDate: candBirthDate,
    throws: resolvedCandHand.throws,
    bats: resolvedCandHand.bats,
    ...(cand.heightCm ? { heightCm: cand.heightCm, weightKg: cand.weightKg } : {}),
    firstRoundSpotlight: isFirstRounder,
    isOneClubMan: true,
    previousAnnualSalary: 0,
    careerTeamHistory: [
      {
        teamLabel: KBO_TEAMS[teamId].name,
        teamId,
        league: 'KBO',
        fromSeason: ds.season,
        note: `${ds.season} ${notation} 지명`,
      },
    ],
    name: cand.name,
    teamId,
    category: '국내',
    nationality: '한국',
    draftYear: ds.season,
    acquisitionInfo: {
      type: '드래프트',
      draftYear: ds.season,
      draftRound: round === 0 ? 1 : round === 101 ? 1 : round,
      draftPick: overallPick,
      label: acquisitionLabel,
    },
    role: cand.role,
    position: cand.position,
    pitchRole: cand.role === '투수' || cand.isTwoWay ? (cand.position === 'SP' || cand.isTwoWay ? '선발' : '중간') : undefined,
    isTwoWay: cand.isTwoWay ? true : undefined,
    twoWayMode: cand.isTwoWay ? 'AUTO_DUAL' : undefined,
    twoWaySecondaryPosition: cand.isTwoWay
      ? cand.twoWaySecondaryPosition ?? (cand.role === '투수' ? 'RF' : 'SP')
      : undefined,
    age: candResolvedAge,
    ability: cand.ability,
    potential: cand.potential,
    abilityStatus: '확정',
    form: isFirstRounder ? 1 : 0,
    fatigue: 0,
    lastPitchedRound: 0,
    consecutiveAppearances: 0,
    rosterTier: '2군',
    gameDayActive: false,
    uniformNumber: shouldDeferUntilSeasonEnd
      ? undefined
      : allocateTeamUniformNumber(
          next.players,
          teamId,
          false,
          undefined,
          getTeamRetiredNumbers(next, teamId)
        ),
    contract: {
      status: '확정',
      currency: 'KRW',
      years: 1,
      yearsRemaining: 1,
      startSeason: ds.season,
      endSeason: ds.season,
      annualSalary: getKboMinSalaryBillion(ds.season),
      signingBonus: cand.signingBonusBillion,
      totalValue: Number((getKboMinSalaryBillion(ds.season) + cand.signingBonusBillion).toFixed(2)),
      note: `${ds.season} ${notation} · ${cand.school} (계약금 ${cand.signingBonusBillion}억)`,
    },
    injury: null,
    morale: isFirstRounder ? '만족' : '평가 대기',
    trainingFocus: null,
    serviceYears: 0,
    clubTenureSeasons: 1,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    rookieInfo: {
      draftId: cand.id,
      pickNotation: notation,
      round,
      pickInRound,
      originType: cand.originType,
      school: cand.school,
      signingBonusBillion: cand.signingBonusBillion,
      amateurSummary: cand.amateurSummary,
    },
    stats: cand.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    postseasonStats: cand.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
  };
  ensurePlayerRichMetadata(draftedPlayer);
  ensurePlayerOotpRatingsInPlace(draftedPlayer);
  if (!cand.isOverseasReturnee) {
    draftedPlayer.originType = 'virtual';
  } else {
    const matchedOv = next.amateurAndOverseas?.overseasPlayers.find(
      (o) => o.permanentId === permId || o.name === cand.name
    );
    if (matchedOv?.birthDate) {
      draftedPlayer.birthDate = matchedOv.birthDate;
    }
    const isProClubLabel = (lbl: string | undefined): lbl is string =>
      Boolean(
        lbl &&
          lbl !== '무소속(FA)' &&
          lbl !== 'FA/방출' &&
          !lbl.endsWith('고') &&
          !lbl.endsWith('대') &&
          !lbl.includes('병역')
      );
    const lastRealClubFromHistory = matchedOv?.transferHistory
      ?.map((ev) => (isProClubLabel(ev.toClub) ? ev.toClub : isProClubLabel(ev.fromClub) ? ev.fromClub : undefined))
      .find((lbl): lbl is string => Boolean(lbl));
    const ovClubLabel = isProClubLabel(matchedOv?.clubName)
      ? matchedOv!.clubName
      : lastRealClubFromHistory ?? '미국 프로(해외직행)';
    const ovLeagueRaw =
      matchedOv?.league && matchedOv.league !== 'FA/방출' ? matchedOv.league : 'MLB/마이너';
    const ovLeagueCode: 'MLB' | 'MiLB' | 'NPB' | '해외' =
      ovLeagueRaw === 'NPB' || ovLeagueRaw === 'NPB2군'
        ? 'NPB'
        : ovLeagueRaw === 'MLB'
          ? 'MLB'
          : 'MiLB';
    draftedPlayer.isOneClubMan = false;
    draftedPlayer.previousLeagueClub = `${ovClubLabel} (${ovLeagueRaw})`;
    draftedPlayer.careerTeamHistory = [
      {
        teamLabel: ovClubLabel,
        league: ovLeagueCode,
        mlbTeamName: ovLeagueCode === 'MLB' || ovLeagueCode === 'MiLB' ? ovClubLabel : undefined,
        fromSeason: matchedOv?.mlbDebutSeason ?? Math.max(2015, ds.season - 4),
        toSeason: Math.max(2015, ds.season - 1),
        note: `해외 프로야구 소속 경력 (${ovLeagueRaw}) · KBO 규약 제107조 드래프트 복귀`,
      },
      ...(draftedPlayer.careerTeamHistory ?? []),
    ];
    if (matchedOv?.militaryStatus === '군필') {
      draftedPlayer.militaryStatus = '군필';
      draftedPlayer.militaryNote = matchedOv.militaryNote ?? '해외 복귀 유예기간 중 병역 의무 이행 완료 (군필)';
    } else if (matchedOv?.militaryStatus === '면제') {
      draftedPlayer.militaryStatus = '예술·체육요원';
      draftedPlayer.militaryNote = matchedOv.militaryNote ?? '병역 면제 (예술·체육요원)';
    }
  }

  if (shouldDeferUntilSeasonEnd) {
    // 정규시즌·포스트시즌 중 지명된 차기 시즌 신인은 시즌 종료(오프시즌 진입) 후 정식 합류
    if (!next.pendingDraftedRookies) next.pendingDraftedRookies = [];
    next.pendingDraftedRookies = next.pendingDraftedRookies.filter((e) => e.player.id !== pid);
    next.pendingDraftedRookies.push({
      joinSeason: ds.season,
      draftedInSeason: next.season,
      player: draftedPlayer,
    });
  } else {
    next.players[pid] = draftedPlayer;
    // 오프시즌(시즌 종료 후) 즉시 합류 드래프트인 경우 구단별 비중복 가상 신인 프로필 사진 배정
    assignUniqueVirtualRookiePortraitInPlace(next, draftedPlayer);
  }

  markUlsanPlayerDrafted(next, cand.name, teamId, draftDate);
  markAmateurOrOverseasDraftedInPlace(next, permId, teamId, ds.season);

  // 전체 구단 영입 현황 기록 (신인 드래프트 · 전 구단 자동 기록)
  recordLeagueAcquisitionInPlace(
    next,
    {
      dedupeKey: `draft-${ds.season}-${overallPick}-${cand.id}`,
      season: ds.season,
      date: draftDate,
      category: '신인',
      playerId: pid,
      playerName: cand.name,
      position: cand.position,
      previousTeamLabel: `${cand.school} (${cand.originType})`,
      acquiringTeamId: teamId,
      contractAmountLabel: `계약금 ${cand.signingBonusBillion.toFixed(1)}억`,
      note: shouldDeferUntilSeasonEnd ? `${notation} 지명 (${next.season} 시즌 종료 후 합류)` : `${notation} 지명`,
    },
    { pushNewsAlert: false }
  );

  // 1라운더 및 초희귀 투타겸업 신인 특별 구단 효과 (팬 기대감 · 구단 인기도 상승 · 특보 발행)
  if (isFirstRounder || cand.isTwoWay) {
    const tState = next.teams[teamId];
    if (tState) {
      tState.fanSentiment = Math.min(100, (tState.fanSentiment ?? 65) + (cand.isTwoWay ? 4 : 2));
      tState.popularity = Math.min(100, tState.popularity + (cand.isTwoWay ? 3 : 1));
      if (teamId === next.playerTeamId) {
        tState.fanSentimentReason = cand.isTwoWay
          ? `극희귀 투타겸업(이도류) 신인 ${cand.name}(${cand.school}) 지명으로 구단 팬덤 열광`
          : round === 0
          ? `창단 우선 지명 특급 신인 ${cand.name}(${cand.school}) 지명으로 팬 기대감 고조`
          : `1라운더 특급 신인 ${cand.name}(${cand.school}) 지명으로 팬 기대감 고조`;
      }
    }
    if (cand.isTwoWay || teamId === next.playerTeamId || pickInRound === 1) {
      const roundLabel =
        round === 0
          ? '특별 우선 지명'
          : round === 101
          ? '창단 추가 특별 지명'
          : `${round}라운드`;
      pushNews(next, {
        date: draftDate,
        category: '이적·계약',
        eventType: 'ROOKIE_SELECTION',
        headline: cand.isTwoWay
          ? `[역대급 투타겸업 지명] ${KBO_TEAMS[teamId].shortName}, ${notation} 초희귀 이도류 ${cand.school} ${cand.name}(${cand.position}/${cand.twoWaySecondaryPosition ?? 'RF'}) 지명!`
          : round === 0
          ? `[창단 우선 지명] ${KBO_TEAMS[teamId].shortName}, ${notation} ${cand.school} ${cand.name}(${cand.position}) 지명!`
          : `[1라운더 탄생] ${KBO_TEAMS[teamId].shortName}, ${notation} ${cand.school} ${cand.name}(${cand.position}) 지명!`,
        body: cand.isTwoWay
          ? `${KBO_TEAMS[teamId].name}이 ${ds.season} KBO 신인 드래프트 ${roundLabel} 전체 ${overallPick}순위로 극히 희귀한 투타겸업(이도류) 유망주 ${cand.school} 출신 ${cand.name}(${cand.position}/${cand.twoWaySecondaryPosition ?? 'RF'} · 능력 ${cand.ability} / 잠재 ${cand.potential} · 계약금 ${cand.signingBonusBillion}억 원)을 지명했습니다.`
          : `${KBO_TEAMS[teamId].name}이 ${ds.season} KBO 신인 드래프트 ${roundLabel} 전체 ${overallPick}순위로 ${cand.school} 출신 ${cand.name}(능력 ${cand.ability} / 잠재 ${cand.potential} · 계약금 ${cand.signingBonusBillion}억 원)을 호명했습니다.`,
        teamId,
        isHighlight: true,
      });
    }
  }

  if (teamId === next.playerTeamId) {
    let remainingBonusToSettle = cand.signingBonusBillion;
    // 창단 모드 첫 공식 신인 드래프트(2027.09.15 · 2028 드래프트) 계약금은 잔여 초기 선수단 구성비(100억)에서 우선 집행
    if (
      next.expansion &&
      teamId === '신생' &&
      ds.season <= 2028 &&
      !next.expansion.initialDraftCompleted
    ) {
      const expFin = next.expansion.finances;
      const availInitFund = Math.max(
        0,
        expFin.initialRosterFundBillion - expFin.initialRosterFundSpentBillion
      );
      const coveredByInitFund = Math.min(availInitFund, remainingBonusToSettle);
      if (coveredByInitFund > 0) {
        expFin.initialRosterFundSpentBillion = Number(
          (expFin.initialRosterFundSpentBillion + coveredByInitFund).toFixed(2)
        );
        remainingBonusToSettle = Number((remainingBonusToSettle - coveredByInitFund).toFixed(2));
      }
    }
    if (remainingBonusToSettle > 0) {
      next.finances.krwUnpaidBillion = Number(
        (next.finances.krwUnpaidBillion + remainingBonusToSettle).toFixed(2)
      );
      next.finances.obligations.push({
        id: `ob-draft-${pid}`,
        label: `신인 ${cand.name} (${notation}) 계약금`,
        currency: 'KRW',
        amount: remainingBonusToSettle,
        paidAmount: 0,
      });
      autoSettleUnpaidObligationsInPlace(next, { dateIso: draftDate, logSummary: false });
    }
  }
  return true;
}

function finalizeDraftIfDoneInPlace(next: CareerSave): void {
  const ds = next.draftState;
  const teamCount = Math.max(10, ds.draftOrder?.length || 10);
  const hasSchedule = Array.isArray(ds.pickSchedule) && ds.pickSchedule.length > 0;
  const totalSlots = hasSchedule ? ds.pickSchedule!.length : 11 * teamCount;
  const isDone = hasSchedule
    ? (ds.currentSlotIndex ?? 0) >= totalSlots || ds.picks.length + (ds.unusedPickCount ?? 0) >= totalSlots
    : ds.currentRound > 11 || ds.picks.length >= totalSlots;

  if (isDone) {
    if (!ds.completed) {
      ds.completed = true;
      if (next.expansion && ds.season <= 2028) {
        next.expansion.initialDraftCompleted = true;
      }
      recordRookieSigningBonusTop10InPlace(next);
      const myPicks = ds.picks.filter((p) => p.teamId === next.playerTeamId);
      const bonusSum = myPicks.reduce((s, p) => s + p.signingBonusBillion, 0);
      next.transactionLogs.unshift({
        id: `tx-draft-done-${Date.now()}`,
        date: getCareerCurrentIsoDate(next),
        type: '드래프트',
        teamId: next.playerTeamId,
        summary: `${ds.season} 신인 드래프트 (${ds.picks.length}픽) 완료 · ${KBO_TEAMS[next.playerTeamId]?.shortName ?? next.playerTeamId} ${myPicks.length}명 지명`,
        detail:
          (next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON') && ds.season > next.season
            ? `지명 신인은 ${next.season}시즌 종료(오프시즌 진입) 후 구단 2군에 정식 합류합니다 · 계약금 합계 ${bonusSum.toFixed(1)}억 원 자동 정산`
            : `지명 신인 계약금 합계 ${bonusSum.toFixed(1)}억 원 자동 정산 완료`,
      });
    }
  }
}

function advanceDraftPointer(ds: CareerSave['draftState']): void {
  if (Array.isArray(ds.pickSchedule) && ds.pickSchedule.length > 0) {
    const nextIdx = (ds.currentSlotIndex ?? 0) + 1;
    ds.currentSlotIndex = nextIdx;
    if (nextIdx < ds.pickSchedule.length) {
      const slot = ds.pickSchedule[nextIdx];
      ds.currentRound = slot.round;
      ds.currentPickInRound = slot.pickInRound;
    } else {
      ds.currentRound = 12;
      ds.currentPickInRound = 1;
    }
    return;
  }
  const teamCount = Math.max(10, ds.draftOrder?.length || 10);
  if (ds.currentPickInRound < teamCount) {
    ds.currentPickInRound += 1;
  } else if (ds.currentRound < 11) {
    ds.currentRound += 1;
    ds.currentPickInRound = 1;
  } else {
    ds.currentRound = 12;
    ds.currentPickInRound = 1;
  }
}

/**
 * 현실적인 KBO 신인 드래프트 AI 지명 엔진 (라운드 전략 · 잠재력/고졸 우대 · 투수/야수 균형 · 포지션 편중 방지 · 구단 니즈 반영)
 * - 1~2R: 고졸 특급 투수·센터라인/거포 유망주 및 최상위 대졸/해외파 복귀 최우선 (독립리그/울산 웨일즈 1R 싹쓸이 차단)
 * - 전 라운드: 구단당 11지명 기준 투수 5~6명 / 야수 5~6명 균형 유도, 동일 포지션(1루/포수 등) 과잉 중복 차단
 * - 구단별 소폭 스카우팅 시각차(±2~4)로 자연스러운 순번 변동·스틸픽 구현
 */
function selectAiDraftCandidate(
  career: CareerSave,
  teamId: TeamId,
  round: number,
  rng: SeededRng
) {
  const ds = career.draftState;
  const available = ds.candidates.filter((c) => !c.draftedBy);
  if (available.length === 0) return null;

  // 1) 이번 드래프트에서 해당 구단이 이미 지명한 선수 분포 집계
  const teamDrafted = ds.candidates.filter((c) => c.draftedBy === teamId);
  let draftedPitchers = 0;
  let draftedBatters = 0;
  const posCount: Partial<Record<Position, number>> = {};
  for (const p of teamDrafted) {
    if (p.role === '투수') draftedPitchers += 1;
    else draftedBatters += 1;
    posCount[p.position] = (posCount[p.position] ?? 0) + 1;
  }

  // 2) 해당 구단의 현역 로스터(1·2군) 세대교체·포지션 니즈 분석
  const clubPlayers = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      !isMilitaryServing(p.militaryStatus)
  );
  const youngSpDepth = clubPlayers.filter(
    (p) => p.position === 'SP' && p.age <= 26 && (p.ability >= 60 || p.potential >= 76)
  ).length;
  const youngCatcherDepth = clubPlayers.filter(
    (p) => p.position === 'C' && p.age <= 28 && (p.ability >= 58 || p.potential >= 74)
  ).length;
  const youngMidInfDepth = clubPlayers.filter(
    (p) => (p.position === 'SS' || p.position === '2B') && p.age <= 27 && (p.ability >= 60 || p.potential >= 75)
  ).length;
  const youngCfDepth = clubPlayers.filter(
    (p) => p.position === 'CF' && p.age <= 27 && (p.ability >= 60 || p.potential >= 75)
  ).length;

  const effRound = Math.max(1, round || 1);
  const potWeight = effRound <= 2 ? 1.35 : effRound <= 5 ? 1.08 : 0.82;
  const abWeight = effRound <= 2 ? 0.42 : effRound <= 5 ? 0.54 : 0.65;
  const noiseAmp = effRound === 1 ? 2.4 : effRound <= 4 ? 3.2 : 4.2;

  const gradeBonusMap: Record<string, number> = {
    S: effRound <= 2 ? 5.0 : 3.0,
    'A+': effRound <= 2 ? 2.8 : 1.8,
    A: 1.0,
    'B+': 0,
    B: effRound <= 2 ? -2.2 : -0.6,
    C: effRound <= 3 ? -4.0 : -1.0,
  };

  const scored = available.map((c) => {
    const isIndepNonReturnee = c.originType === '독립리그' && !c.isOverseasReturnee;
    let val = c.potential * potWeight + c.ability * abWeight;

    // 극희귀 투타겸업(이도류) & 해외파 복귀 특급 자원 우대
    if (c.isTwoWay) val += 15;
    if (c.isOverseasReturnee) val += effRound <= 2 ? 4.5 : 2.5;

    // 스카우트 등급 반영
    if (c.scoutGrade && c.scoutGrade in gradeBonusMap) {
      val += gradeBonusMap[c.scoutGrade];
    }

    // 출신·연령 현실 보정: 1~2R은 고졸(18~19세) 잠재력 최우선, 독립리그/울산 웨일즈는 중·하위 라운드(4~11R) 현실 배치
    if (c.originType === '고졸' && c.age <= 19) {
      val += effRound === 1 ? 4.2 : effRound === 2 ? 2.6 : effRound <= 5 ? 1.2 : 0;
    } else if (c.originType === '대학') {
      if (effRound === 1) {
        // 1R 대졸은 최상위(POT 85+) 즉시전력감만 경쟁력 유지 (실제 KBO 1R 고졸 70~90% · 대졸 1~3명 분포)
        val += c.potential >= 85 ? -0.5 : -5.5;
      } else if (effRound === 2) {
        val += c.potential >= 81 ? 0.2 : -2.2;
      } else if (effRound >= 6) {
        val += 1.4; // 하위 라운드 대졸 즉시전력/불펜 수요
      }
    } else if (isIndepNonReturnee) {
      if (c.potential < 86) {
        val +=
          effRound === 1
            ? -18.0
            : effRound === 2
            ? -13.0
            : effRound === 3
            ? -7.5
            : effRound === 4
            ? -3.5
            : effRound >= 6
            ? 1.2
            : 0;
      }
    }
    if (c.age >= 22 && effRound <= 2 && !c.isOverseasReturnee) {
      val -= (c.age - 21) * 1.4;
    }

    // 라운드별 KBO 포지션 가치 (1R 투수 60~75% + 센터라인/거포 3B 우대, 1B/LF 상위 지명 억제)
    if (effRound === 1) {
      if (c.position === 'SP') val += 4.8;
      else if (c.position === 'RP') val += 2.6;
      else if (c.position === 'SS') val += 2.6;
      else if (c.position === 'C') val += 1.8;
      else if (c.position === 'CF') val += 1.6;
      else if (c.position === '3B') val += 1.0;
      else if (c.position === '2B') val -= 1.2;
      else if (c.position === 'LF') val -= 2.4;
      else if (c.position === '1B') val -= 3.6;
    } else if (effRound === 2) {
      if (c.position === 'SP') val += 2.8;
      else if (c.position === 'RP') val += 1.8;
      else if (c.position === 'SS' || c.position === 'C' || c.position === 'CF') val += 1.2;
      else if (c.position === '1B') val -= 2.2;
      else if (c.position === 'LF') val -= 1.2;
    } else if (effRound <= 5) {
      if (c.role === '투수') val += 1.2;
      if (c.position === '1B') val -= 1.2;
    }

    // 구단 현역 로스터 니즈 보정
    if (c.position === 'SP' && youngSpDepth < 3) val += 2.2;
    if (c.position === 'C' && youngCatcherDepth < 2) val += 2.0;
    if ((c.position === 'SS' || c.position === '2B') && youngMidInfDepth < 2) val += 1.5;
    if (c.position === 'CF' && youngCfDepth < 2) val += 1.2;

    // 11지명 구단별 투수(5~6명) / 야수(5~6명) 균형 및 동일 포지션 중복 방지 가드레일
    const samePosCount = posCount[c.position] ?? 0;
    if (c.role === '투수') {
      if (draftedPitchers >= 7) val -= 16;
      else if (draftedPitchers >= 6) val -= 8;
      else if (effRound >= 4 && draftedPitchers === 0) val += 8.5;
      else if (effRound >= 6 && draftedPitchers < 3) val += 7.5;
      else if (effRound >= 8 && draftedPitchers < 5) val += 6.5;

      if (c.position === 'SP' && samePosCount >= 4) val -= 5.5;
      if (c.position === 'RP' && samePosCount >= 4) val -= 5.0;
    } else {
      if (draftedBatters >= 6) val -= 14;
      else if (draftedBatters >= 5 && draftedPitchers < 4) val -= 7.5;
      else if (effRound >= 7 && draftedBatters < 3) val += 7.0;
      else if (effRound >= 9 && draftedBatters < 4) val += 5.5;

      if (c.position === 'C') {
        if (samePosCount >= 2) val -= 22;
        else if (samePosCount >= 1) val -= 7.5;
        else if (effRound >= 6) val += 3.6;
      } else if (c.position === '1B') {
        if (samePosCount >= 1) val -= 11;
        if (samePosCount >= 2) val -= 20;
      } else {
        if (samePosCount >= 2) val -= 14;
        else if (samePosCount >= 1) val -= 3.2;
      }
    }

    // 구단별 스카우팅 시각차(소폭 변동성) 부여
    const scoutNoise = (rng.next() + rng.next() - 1) * noiseAmp;
    return { candidate: c, score: val + scoutNoise };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.candidate ?? available[0];
}

function assertRookieDraftDateOpen(career: CareerSave): void {
  // 기존 단위테스트(INTRO 초기 상태)만 예외 허용 — 일반·창단 모드 모두 공식 개최일(매년 9월 15일) 준수
  if (career.phase === 'INTRO') return;
  const info = getRookieDraftScheduleInfo(career);
  if (info.isLockedBeforeDate) {
    throw new Error(
      `${info.draftClassYear} KBO 신인 드래프트는 공식 개최일(${info.formattedDate} · D-${info.daysRemaining}일)부터 진행할 수 있습니다.`
    );
  }
}

/**
 * Advances exactly ONE AI draft pick across ALL rounds (including expansion priority/special slots).
 * Stops and throws if it is currently the user's pick.
 */
export function stepNextDraftPick(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  assertRookieDraftDateOpen(career);
  const slotCur = getActiveDraftSlot(career.draftState);
  if (!slotCur) {
    throw new Error('신인 드래프트가 모두 종료되었습니다.');
  }
  if (slotCur.teamId === career.playerTeamId) {
    throw new Error('현재 내 구단 지명 차례입니다. 아래 드래프트 풀에서 선수를 직접 지명하세요.');
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const ds = next.draftState;
  const rng = new SeededRng(next.rngState);

  let drafted = false;
  while (!drafted) {
    const chosen = selectAiDraftCandidate(next, slotCur.teamId, slotCur.round, rng);
    if (!chosen) {
      throw new Error('지명 가능한 드래프트 후보가 없습니다.');
    }
    drafted = addDraftedCandidateToCareer(
      next,
      slotCur.teamId,
      chosen.id,
      slotCur.round,
      slotCur.pickInRound,
      slotCur.notation
    );
  }
  advanceDraftPointer(ds);
  finalizeDraftIfDoneInPlace(next);

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * Advances AI picks one by one until the user's club is on the clock.
 */
export function advanceDraftUntilUserTurn(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  assertRookieDraftDateOpen(career);
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const ds = next.draftState;
  if (!getActiveDraftSlot(ds)) {
    return { nextCareer: next, backupSnapshot };
  }

  const rng = new SeededRng(next.rngState);
  while (true) {
    const slot = getActiveDraftSlot(ds);
    if (!slot) break;
    if (slot.teamId === next.playerTeamId) break;
    const chosen = selectAiDraftCandidate(next, slot.teamId, slot.round, rng);
    if (!chosen) break;
    const ok = addDraftedCandidateToCareer(
      next,
      slot.teamId,
      chosen.id,
      slot.round,
      slot.pickInRound,
      slot.notation
    );
    if (ok) advanceDraftPointer(ds);
  }
  finalizeDraftIfDoneInPlace(next);

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * Picks a candidate for the user's team across ANY slot (priority / special / 1R~11R), advancing by exactly 1 pick.
 */
export function pickDraftCandidateForUser(
  career: CareerSave,
  candidateId: number
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  assertRookieDraftDateOpen(career);
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const ds = next.draftState;
  if (!getActiveDraftSlot(ds)) {
    throw new Error('이미 드래프트가 완료되었습니다.');
  }

  const rng = new SeededRng(next.rngState);

  // If AI picks precede the user's current pick, step up to the user's clock first
  while (true) {
    const slot = getActiveDraftSlot(ds);
    if (!slot) break;
    if (slot.teamId === next.playerTeamId) break;
    const chosen = selectAiDraftCandidate(next, slot.teamId, slot.round, rng);
    if (!chosen) break;
    const ok = addDraftedCandidateToCareer(
      next,
      slot.teamId,
      chosen.id,
      slot.round,
      slot.pickInRound,
      slot.notation
    );
    if (ok) advanceDraftPointer(ds);
  }

  const userSlot = getActiveDraftSlot(ds);
  if (!userSlot) {
    finalizeDraftIfDoneInPlace(next);
    next.rngState = rng.getState();
    next.version = bumpVersion(next.version);
    next.updatedAt = new Date().toISOString();
    return { nextCareer: next, backupSnapshot };
  }

  if (userSlot.teamId !== next.playerTeamId) {
    throw new Error('현재 내 구단 지명 차례가 아닙니다.');
  }

  const target = ds.candidates.find((c) => c.id === candidateId && !c.draftedBy);
  if (!target) throw new Error('선택할 수 없는 드래프트 후보입니다.');
  const userDrafted = addDraftedCandidateToCareer(
    next,
    userSlot.teamId,
    target.id,
    userSlot.round,
    userSlot.pickInRound,
    userSlot.notation
  );
  if (!userDrafted) {
    throw new Error(`${target.name} 선수는 이미 리그에 등록된 동일 선수로 지명할 수 없습니다. 다른 후보를 선택해 주세요.`);
  }
  advanceDraftPointer(ds);
  finalizeDraftIfDoneInPlace(next);

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * Full or remaining auto-draft completion (사용자 승인 후 잔여 지명 자동 완료)
 */
export function autoCompleteRemainingDraft(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (!getActiveDraftSlot(career.draftState)) {
    return { nextCareer: career, backupSnapshot: career };
  }
  assertRookieDraftDateOpen(career);
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const ds = next.draftState;
  const rng = new SeededRng(next.rngState);

  while (true) {
    const slot = getActiveDraftSlot(ds);
    if (!slot) break;
    const chosen = selectAiDraftCandidate(next, slot.teamId, slot.round, rng);
    if (!chosen) break;
    const ok = addDraftedCandidateToCareer(
      next,
      slot.teamId,
      chosen.id,
      slot.round,
      slot.pickInRound,
      slot.notation
    );
    if (!ok) continue;
    advanceDraftPointer(ds);
  }

  ds.completed = true;
  if (next.expansion && ds.season <= 2028) {
    next.expansion.initialDraftCompleted = true;
  }
  recordRookieSigningBonusTop10InPlace(next);
  const myPicks = ds.picks.filter((p) => p.teamId === next.playerTeamId);
  const bonusSum = myPicks.reduce((s, p) => s + p.signingBonusBillion, 0);

  next.transactionLogs.unshift({
    id: `tx-draft-done-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '드래프트',
    teamId: next.playerTeamId,
    summary: `${ds.season} 신인 드래프트 (${ds.picks.length}픽) 완료 · ${KBO_TEAMS[next.playerTeamId]?.shortName ?? next.playerTeamId} ${myPicks.length}명 지명`,
    detail:
      (next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON') && ds.season > next.season
        ? `지명 신인은 ${next.season}시즌 종료(오프시즌 진입) 후 구단 2군에 정식 합류합니다 · 계약금 합계 ${bonusSum.toFixed(1)}억 원 정산`
        : `지명 신인 계약금 합계 ${bonusSum.toFixed(1)}억 원 정산`,
  });

  queueMediaInterviewInPlace(next, 'ROOKIE_DRAFT', {
    playerName: myPicks[0]?.playerName ?? '1라운드 지명 신인',
  });

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export interface FirstTeamRosterLimits {
  isExpandedPeriod: boolean;
  /** 1군 등록 정원 (정규 30명 · 9월 확대 34명 · 포스트시즌 30명) */
  maxRegistered: number;
  /** 당일 출장 정원 (정규 28명 · 9월 확대 32명 · 포스트시즌 30명) */
  maxGameDayActive: number;
  /** 자동 정비 목표 등록 인원 (등록 정원과 동일) */
  targetStandardCap: number;
  label: string;
}

/** KBO 공식 1군 엔트리 정원 조회 (기준값은 expansionRules.getKboFirstTeamLimits) */
export function getKboFirstTeamRosterLimits(career: CareerSave): FirstTeamRosterLimits {
  const limits = getKboFirstTeamLimits(career, getCurrentCareerDate(career).isoDate);
  const kind = limits.isExpandedPeriod
    ? '9월 확대 엔트리'
    : career.phase === 'POSTSEASON'
      ? '포스트시즌 엔트리'
      : '정규 엔트리';
  return {
    ...limits,
    targetStandardCap: limits.maxRegistered,
    label: `${kind} (등록 ${limits.maxRegistered}명 · 출장 ${limits.maxGameDayActive}명)`,
  };
}

export function updateRosterPlacement(
  career: CareerSave,
  playerId: string,
  action: {
    rosterTier?: RosterTier;
    gameDayActive?: boolean;
    trainingFocus?: TrainingFocus;
    positionTrainingTarget?: Position | null;
  }
): CareerSave {
  const next = cloneCareer(career);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId) return career;
  const limits = getKboFirstTeamRosterLimits(next);

  if (action.rosterTier !== undefined) {
    if (action.rosterTier === '1군') {
      if (
        p.rosterTier === '은퇴' ||
        p.rosterTier === '해외이적' ||
        p.rosterTier === 'FA' ||
        p.rosterTier === '제외후보'
      ) {
        throw new Error(`${p.name} 선수는 현재 '${p.rosterTier}' 상태이므로 1군에 등록할 수 없습니다.`);
      }
      if (p.overseasTrainingLocation) {
        throw new Error(`${p.name} 선수는 현재 ${p.overseasTrainingLocation} 해외연수 중이므로 1군에 콜업할 수 없습니다.`);
      }
      if (isMilitaryServing(p.militaryStatus)) {
        throw new Error(
          `${p.name} 선수는 현재 상무 피닉스 군 복무 중${p.militaryReturnSeason ? `(${p.militaryReturnSeason}시즌 전역 예정)` : ''}이므로 1군에 콜업할 수 없습니다.`
        );
      }
      if (p.rosterTier === '육성') {
        throw new Error(`${p.name} 선수는 육성선수입니다. 먼저 정식선수 전환(2군 등록)을 완료한 뒤 1군에 콜업하세요.`);
      }
      if (isPlayerBlockedFromFirstTeamByRehab(p)) {
        throw new Error(
          `${p.name} 선수는 현재 재활 ${p.injury?.rehabStage ?? 1}단계(${p.injury?.rehabStageLabel ?? '치료 및 회복'}) 진행 중이므로 1군에 등록할 수 없습니다. 재활 완료(7단계) 후 1군 복귀를 승인하세요.`
        );
      }
      const current1st = Object.values(next.players).filter(
        (x) => x.teamId === next.playerTeamId && x.rosterTier === '1군'
      );
      if (current1st.length >= limits.maxRegistered && p.rosterTier !== '1군') {
        throw new Error(
          `1군 등록 엔트리는 최대 ${limits.maxRegistered}명(${limits.isExpandedPeriod ? '9월 확대 엔트리' : '정규'})입니다. 먼저 다른 선수를 2군으로 내리세요.`
        );
      }
    }
    const wasInLineup = next.teams[next.playerTeamId].lineupOrder.includes(playerId);
    p.rosterTier = action.rosterTier;
    if (action.rosterTier !== '1군') {
      p.gameDayActive = false;
      const t = next.teams[next.playerTeamId];
      t.lineupOrder = t.lineupOrder.filter((id) => id !== playerId);
      t.benchOrder = t.benchOrder.filter((id) => id !== playerId);
      t.rotationOrder = t.rotationOrder.filter((id) => id !== playerId);
      t.bullpenOrder = t.bullpenOrder.filter((id) => id !== playerId);
      delete t.lineupPositions[playerId];
      if (wasInLineup && t.lineupOrder.length < 9) {
        reconcileTeamLineupPositionsInPlace(next, next.playerTeamId);
      }
    } else {
      const activeCount = Object.values(next.players).filter(
        (x) => x.teamId === next.playerTeamId && x.rosterTier === '1군' && x.gameDayActive && x.id !== playerId
      ).length;
      if (action.gameDayActive === undefined) {
        p.gameDayActive = !p.injury && activeCount < limits.maxGameDayActive;
      }
      if (p.role === '타자') {
        if (!next.teams[next.playerTeamId].lineupOrder.includes(playerId) && !next.teams[next.playerTeamId].benchOrder.includes(playerId)) {
          next.teams[next.playerTeamId].benchOrder.push(playerId);
        }
      } else {
        if (!next.teams[next.playerTeamId].rotationOrder.includes(playerId) && !next.teams[next.playerTeamId].bullpenOrder.includes(playerId)) {
          next.teams[next.playerTeamId].bullpenOrder.push(playerId);
        }
      }
    }
  }

  if (action.gameDayActive !== undefined) {
    if (action.gameDayActive && isMilitaryServing(p.militaryStatus)) {
      throw new Error(`${p.name} 선수는 상무 피닉스 군 복무 중이므로 1군 출장 명단에 등록할 수 없습니다.`);
    }
    if (action.gameDayActive && p.rosterTier !== '1군') {
      throw new Error('1군 등록 선수만 당일 출장 명단에 넣을 수 있습니다.');
    }
    if (action.gameDayActive && p.injury) {
      if (isPlayerBlockedFromFirstTeamByRehab(p)) {
        throw new Error(
          `${p.name} 선수는 재활 ${p.injury.rehabStage ?? 1}단계(${p.injury.rehabStageLabel ?? '재활중'}) 진행 중으로 1군 경기 출전이 제한됩니다.`
        );
      }
      throw new Error(`${p.name} 선수는 부상 회복 중(${p.injury.daysRemaining}일 남음)입니다.`);
    }
    if (action.gameDayActive && !p.gameDayActive) {
      // 출장 정원이 가득 찼으면 같은 역할의 비주전 최저 능력치 선수 1명과 자동 교체 (등록 30 / 출장 28 규정 유지)
      const swappedOut = freeGameDayActiveSlotInPlace(next, next.playerTeamId, playerId, limits.maxGameDayActive);
      if (swappedOut) {
        next.transactionLogs.unshift({
          id: `tx-active-swap-${Date.now()}`,
          date: getCareerCurrentIsoDate(next),
          type: '엔트리',
          teamId: next.playerTeamId,
          summary: `당일 출장 교체: ${p.name} 출장 ↔ ${swappedOut.name} 출장 제외 (1군 등록 유지)`,
          detail: `당일 출장 정원 ${limits.maxGameDayActive}명 유지를 위해 비등판 휴식 선발 또는 비주전 선수를 출장 제외로 전환`,
        });
      }
    }
    if (action.gameDayActive) {
      const activeCount = Object.values(next.players).filter(
        (x) => x.teamId === next.playerTeamId && x.rosterTier === '1군' && x.gameDayActive
      ).length;
      if (activeCount >= limits.maxGameDayActive && !p.gameDayActive) {
        throw new Error(
          `당일 출장 엔트리는 최대 ${limits.maxGameDayActive}명(${limits.isExpandedPeriod ? '9월 확대 엔트리' : '정규'})입니다.`
        );
      }
    }
    p.gameDayActive = action.gameDayActive;
    // 단장이 직접 제외한 선수는 불펜 자동 교대 대상에서 제외 (다시 '출장'으로 바꾸면 해제)
    p.gameDayExcludedByUser = action.gameDayActive ? undefined : true;
  }

  if (action.trainingFocus !== undefined) {
    p.trainingFocus = action.trainingFocus;
  }

  if (action.positionTrainingTarget !== undefined) {
    if (p.role === '타자') {
      if (p.isTwoWay) {
        const target = action.positionTrainingTarget;
        if (target && target !== p.position && ALL_FIELD_POSITIONS.includes(target)) {
          ensurePlayerPositionProficiencyInPlace(p);
          p.positionTrainingTarget = target;
        } else {
          p.positionTrainingTarget = null;
        }
      } else {
        setPositionTrainingInPlace(next, p, action.positionTrainingTarget);
      }
    } else {
      p.positionTrainingTarget = null;
    }
  }

  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 2군/대기 선수를 1군 엔트리로 콜업합니다. (최대 30인, 당일 출장 28인 자동 배정 + 로그 기록)
 * 상무 피닉스 군 복무 중인 선수는 전역 복귀 전까지 1군 콜업을 엄격히 차단합니다.
 */
export function callUpPlayer(career: CareerSave, playerId: string): CareerSave {
  const pCur = career.players[playerId];
  if (!pCur || pCur.teamId !== career.playerTeamId) {
    throw new Error('콜업할 소속 선수를 찾을 수 없습니다.');
  }
  if (isMilitaryServing(pCur.militaryStatus)) {
    throw new Error(
      `${pCur.name} 선수는 현재 상무 피닉스 군 복무 중${pCur.militaryReturnSeason ? `(${pCur.militaryReturnSeason}시즌 전역 예정)` : ''}이므로 1군에 콜업할 수 없습니다.`
    );
  }
  if (pCur.overseasTrainingLocation) {
    throw new Error(
      `${pCur.name} 선수는 현재 ${pCur.overseasTrainingLocation} 해외연수 중${pCur.overseasTrainingReturnRound ? `(R${pCur.overseasTrainingReturnRound} 복귀 예정)` : ''}이므로 복귀 전까지 1군에 콜업할 수 없습니다.`
    );
  }
  if (pCur.rosterTier === '1군') {
    throw new Error(`${pCur.name} 선수는 이미 1군 엔트리에 등록되어 있습니다.`);
  }
  if (pCur.rosterTier === '육성') {
    throw new Error(`${pCur.name} 선수는 육성선수(등번호 #${pCur.uniformNumber ?? '100+'})입니다. 먼저 '정식선수 전환'을 완료해야 1군 콜업이 가능합니다.`);
  }
  if (pCur.rehabReplacedByPlayerId) {
    throw new Error(
      `${pCur.name} 선수는 현재 6주 부상 대체 외국인이 투입되어 재활 명단(대기)에 등록 중입니다. 계약·트레이드 > 외국인 탭의 [원소속 복귀] 버튼으로 복귀해 주세요.`
    );
  }
  if (isPlayerBlockedFromFirstTeamByRehab(pCur)) {
    throw new Error(
      `${pCur.name} 선수는 현재 재활 ${pCur.injury?.rehabStage ?? 1}단계(${pCur.injury?.rehabStageLabel ?? '치료 및 회복'}) 진행 중이므로 1군에 콜업할 수 없습니다. 재활 완료(7단계) 후 1군 복귀 등록을 승인하세요.`
    );
  }
  if (
    pCur.rosterTier === '은퇴' ||
    pCur.rosterTier === '해외이적' ||
    pCur.rosterTier === '제외후보' ||
    pCur.rosterTier === 'FA' ||
    pCur.rosterTier === '대기'
  ) {
    throw new Error(`${pCur.name} 선수는 현재 1군 콜업 대상이 아닙니다.`);
  }

  const next = cloneCareer(career);
  const teamId = next.playerTeamId;
  const p = next.players[playerId];
  const limits = getKboFirstTeamRosterLimits(next);
  const current1st = Object.values(next.players).filter(
    (x) => x.teamId === teamId && x.rosterTier === '1군'
  );
  if (current1st.length >= limits.maxRegistered) {
    throw new Error(
      `1군 등록 엔트리(최대 ${limits.maxRegistered}명${limits.isExpandedPeriod ? ' · 9월 확대 엔트리' : ''})가 가득 찼습니다. 먼저 다른 선수를 2군으로 강등하세요.`
    );
  }

  p.rosterTier = '1군';
  // 콜업 선수는 출장 정원이 가득 차도 같은 역할 비주전 1명과 교체해 바로 출장 명단에 포함
  const callUpSwappedOut = p.injury
    ? null
    : freeGameDayActiveSlotInPlace(next, teamId, playerId, limits.maxGameDayActive);
  const activeCount = current1st.filter((x) => x.gameDayActive).length;
  p.gameDayActive = !p.injury && activeCount < limits.maxGameDayActive;
  p.morale = '만족';

  const t = next.teams[teamId];
  t.lineupOrder = t.lineupOrder.filter((id) => id !== playerId);
  t.benchOrder = t.benchOrder.filter((id) => id !== playerId);
  t.rotationOrder = t.rotationOrder.filter((id) => id !== playerId);
  t.bullpenOrder = t.bullpenOrder.filter((id) => id !== playerId);
  delete t.lineupPositions[playerId];

  if (p.role === '투수') {
    const rotLimit = isTwoWayAutoDual(p) ? 6 : 5;
    if ((p.pitchRole === '선발' || (p.isTwoWay && p.position === 'SP')) && t.rotationOrder.length < rotLimit) {
      p.pitchRole = '선발';
      t.rotationOrder.push(playerId);
    } else {
      t.bullpenOrder.push(playerId);
    }
  } else {
    if (t.lineupOrder.length < 9 && !p.injury) {
      t.lineupOrder.push(playerId);
      t.lineupPositions[playerId] = p.position;
      reconcileTeamLineupPositionsInPlace(next, teamId);
    } else {
      t.benchOrder.push(playerId);
    }
  }

  next.transactionLogs.unshift({
    id: `tx-callup-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '엔트리',
    teamId,
    summary: `1군 콜업: ${p.name} (${p.position} · 능력치 ${p.ability}/${p.potential})`,
    detail: p.gameDayActive
      ? callUpSwappedOut
        ? `1군 등록 및 당일 출장 명단 포함 (출장 정원 유지: ${callUpSwappedOut.name} 출장 제외 전환)`
        : '1군 등록 및 당일 출장 명단 포함'
      : '1군 등록 완료 (출장 명단 대기)',
  });

  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 1군 선수를 2군(퓨처스)으로 강등(엔트리 말소)합니다. 주전 타순 공석 시 1군 벤치에서 자동 보충합니다.
 */
export function demotePlayer(career: CareerSave, playerId: string): CareerSave {
  const pCur = career.players[playerId];
  if (!pCur || pCur.teamId !== career.playerTeamId) {
    throw new Error('강등할 소속 선수를 찾을 수 없습니다.');
  }
  if (pCur.rosterTier !== '1군') {
    throw new Error(`${pCur.name} 선수는 현재 1군 엔트리 소속이 아닙니다.`);
  }

  const next = cloneCareer(career);
  const teamId = next.playerTeamId;
  const p = next.players[playerId];
  const t = next.teams[teamId];

  const wasInLineup = t.lineupOrder.includes(playerId);
  p.rosterTier = '2군';
  p.gameDayActive = false;
  p.gameDayExcludedByUser = undefined;
  recordPlayerDemotionDissatisfactionInPlace(next, p);

  t.lineupOrder = t.lineupOrder.filter((id) => id !== playerId);
  t.benchOrder = t.benchOrder.filter((id) => id !== playerId);
  t.rotationOrder = t.rotationOrder.filter((id) => id !== playerId);
  t.bullpenOrder = t.bullpenOrder.filter((id) => id !== playerId);
  delete t.lineupPositions[playerId];

  // Auto-fill vacated lineup slot from healthy 1군 bench hitter (ensuring 9 unique positions)
  if (wasInLineup && t.lineupOrder.length < 9) {
    reconcileTeamLineupPositionsInPlace(next, teamId);
  }
  syncActingCaptainInPlace(next, teamId);

  next.transactionLogs.unshift({
    id: `tx-demote-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '엔트리',
    teamId,
    summary: `2군 강등(엔트리 말소): ${p.name} (${p.position} · 능력치 ${p.ability})`,
    detail: '2군 퓨처스리그 합류 · 컨디션 회복 및 육성 훈련 전환',
  });

  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * KBO 공식 육성선수 규칙에 따라 육성선수를 정식선수(2군)로 등록 전환합니다.
 * - 정식선수 68명 정원 검사 (육성선수는 별도 관리)
 * - 매년 5월 1일 이후 전환 허용
 * - 드래프트 이력 및 등록 자격 필수 검사
 * - 정식 전환 후에도 1군 엔트리 등록은 별도 처리 (2군 등록)
 * - 기존 계약, 능력치, 경기 기록은 그대로 유지
 */
export function convertDevelopmentalPlayer(
  career: CareerSave,
  playerId: string
): CareerSave {
  const audit = checkDevelopmentalConversionEligibility(career, playerId, career.playerTeamId);
  if (!audit.eligible) {
    throw new Error(audit.reasons[0] ?? '육성선수 정식 전환 조건을 충족하지 못했습니다.');
  }

  const next = cloneCareer(career);
  ensureFranchiseState(next);
  const teamId = next.playerTeamId;
  const p = next.players[playerId];
  const { oldNumber, newNumber, draftAuditNote } = applyDevelopmentalConversionInPlace(
    next,
    playerId,
    teamId,
    getTeamRetiredNumbers(next, teamId)
  );
  const isoDate = getCurrentCareerDate(next).isoDate;

  next.transactionLogs.unshift({
    id: `tx-dev-conv-${Date.now()}`,
    date: isoDate,
    type: '육성',
    teamId,
    summary: `육성선수 정식선수 전환(2군 등록): ${p.name} (#${oldNumber ?? '-'} → #${newNumber})`,
    detail: `${draftAuditNote} · 정식 정원 ${audit.officialRosterCount + 1}/68명 · 기존 계약·능력치·기록 유지 (1군 콜업은 별도 진행)`,
  });

  pushNews(next, {
    date: isoDate,
    category: '이적·계약',
    headline: `[정식선수 전환] ${KBO_TEAMS[teamId].shortName}, 육성선수 ${p.name} 2군 정식 등록 (#${newNumber})`,
    body: `${p.name}(${p.age}세 · ${p.position}) 선수가 5월 1일 이후 정식선수 등록 자격 심사를 통과해 등번호 ${newNumber}번의 정식선수(2군)로 전환됐습니다. 기존 계약과 기록은 유지되며 1군 엔트리 등록은 단장 판단으로 별도 진행됩니다.`,
    teamId,
  });

  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 육성선수를 위약금 없이 자유롭게 방출합니다. (KBO 육성선수 자유 방출 규정)
 */
export function releaseDevelopmentalPlayer(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const pCur = career.players[playerId];
  if (!pCur || pCur.teamId !== career.playerTeamId) {
    throw new Error('방출할 소속 육성선수를 찾을 수 없습니다.');
  }
  if (pCur.rosterTier !== '육성') {
    throw new Error(`${pCur.name} 선수는 육성선수가 아닙니다. 정식선수는 웨이버 방출 절차를 이용하세요.`);
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const p = next.players[playerId];
  const teamId = next.playerTeamId;
  const isoDate = getCurrentCareerDate(next).isoDate;

  p.rosterTier = p.category === '국내' ? 'FA' : '제외후보';
  p.formerTeamId = teamId;
  if (p.category === '국내') {
    p.releasedAfter2026 = true;
  }
  p.gameDayActive = false;
  p.uniformNumber = undefined;
  p.releaseDate = isoDate;
  p.releaseNote = `${isoDate} 단장 결정 육성선수 자유 방출`;
  p.contract = {
    ...p.contract,
    status: '만료',
    annualSalary: 0,
    totalValue: 0,
    yearsRemaining: 0,
    isFAEligible: false,
    pendingExtension: undefined,
    incentiveTarget: undefined,
    incentiveTotalBillion: undefined,
    incentiveBonusBillion: undefined,
    incentivePaid: false,
    optionBonusPaidBillion: 0,
    note: `${isoDate} 단장 결정 육성선수 자유 방출`,
  };
  detachDepartedPlayerFromClubInPlace(next, p, teamId);
  resetPlayerDissatisfactionOnTransferInPlace(next, p, '방출');

  next.releasedPlayersTracker = [
    {
      id: `rel-gm-dev-${next.season}-${p.id}-${Date.now()}`,
      playerId: p.id,
      permanentId: p.permanentId,
      playerName: p.name,
      position: p.position,
      age: p.age,
      ability: p.ability,
      releasedFromTeamId: teamId,
      releasedSeason: next.season,
      releasedDate: isoDate,
      status: '자유계약(무적)' as const,
      currentTeamLabel: '무소속 (FA)',
      statusUpdatedDate: isoDate,
      note: `단장 결정 육성선수 자유 방출 (${p.ability}/${p.potential} · 위약금 없음)`,
    },
    ...(next.releasedPlayersTracker ?? []),
  ].slice(0, 160);

  next.transactionLogs.unshift({
    id: `tx-dev-rel-${Date.now()}`,
    date: isoDate,
    type: '육성',
    teamId,
    summary: `육성선수 자유 방출: ${p.name} (${p.position} · 위약금 없음)`,
    detail: '단장 결정으로 육성선수 규정상 정식 68인 정원 및 구단 자금 부담 없이 자유 방출 완료',
  });

  pushNews(next, {
    date: isoDate,
    category: '이적·계약',
    headline: `[육성선수 방출] ${KBO_TEAMS[teamId].shortName}, 육성선수 ${p.name} 자유 방출`,
    body: `${KBO_TEAMS[teamId].name} 단장 결정으로 육성선수 ${p.name}(${p.position} · ${p.age}세)을 위약금 없이 자유 방출했습니다.`,
    teamId,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * #3: 투수 선발진 로테이션 순번 변경 (1선발~5선발 순서 재배치)
 * - 드래그/직접 순번 지정 시 나머지 투수 순번 자동 정렬
 * - 기존 등판 기록·피로도 및 다음 등판 예정 투수 차례(nextStarterIdx) 보존
 */
export function reorderStartingRotation(
  career: CareerSave,
  fromIndex: number,
  toIndex: number
): CareerSave {
  const next = cloneCareer(career);
  const team = next.teams[next.playerTeamId];
  const rot = [...team.rotationOrder];
  if (
    fromIndex < 0 ||
    fromIndex >= rot.length ||
    toIndex < 0 ||
    toIndex >= rot.length ||
    fromIndex === toIndex
  ) {
    return next;
  }
  const prevNormIdx =
    rot.length > 0
      ? (((team.nextStarterIdx ?? 0) % rot.length) + rot.length) % rot.length
      : 0;
  const prevNextStarterId = rot[prevNormIdx];

  const [moved] = rot.splice(fromIndex, 1);
  rot.splice(toIndex, 0, moved);
  team.rotationOrder = rot;
  team.rotationLockedByUser = true;

  if (rot.length > 0) {
    if (next.gamesPlayed === 0 || next.phase === 'OFFSEASON') {
      // 개막 전·오프시즌에는 단장이 지정한 1선발이 개막전 선발로 등판하도록 0번 유지
      team.nextStarterIdx = 0;
    } else {
      const keptIdx = prevNextStarterId ? rot.indexOf(prevNextStarterId) : -1;
      team.nextStarterIdx = keptIdx >= 0 ? keptIdx : prevNormIdx % rot.length;
    }
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 단장이 다음 경기 선발 등판할 로테이션 순번을 직접 지정
 */
export function setNextStartingPitcher(
  career: CareerSave,
  rotationIndex: number
): CareerSave {
  const next = cloneCareer(career);
  const team = next.teams[next.playerTeamId];
  if (!team || rotationIndex < 0 || rotationIndex >= team.rotationOrder.length) {
    throw new Error('유효하지 않은 선발 순번입니다.');
  }
  const pid = team.rotationOrder[rotationIndex];
  const sp = next.players[pid];
  if (!sp || sp.teamId !== next.playerTeamId) {
    throw new Error('지정할 선발 투수를 찾을 수 없습니다.');
  }
  if (sp.rosterTier !== '1군' || sp.injury || isMilitaryServing(sp.militaryStatus)) {
    throw new Error('부상·2군·군복무 상태가 아닌 1군 선발 투수만 다음 등판으로 지정할 수 있습니다.');
  }
  team.nextStarterIdx = rotationIndex;
  team.rotationLockedByUser = true;
  if (!sp.gameDayActive) {
    const limits = getKboFirstTeamRosterLimits(next);
    const activeCnt = Object.values(next.players).filter(
      (x) => x.teamId === next.playerTeamId && x.rosterTier === '1군' && x.gameDayActive
    ).length;
    if (activeCnt < limits.maxGameDayActive) {
      sp.gameDayActive = true;
      sp.gameDayExcludedByUser = undefined;
    } else {
      const swapOut = team.rotationOrder
        .filter((id) => id !== pid)
        .map((id) => next.players[id])
        .find((x) => x && x.rosterTier === '1군' && x.gameDayActive);
      if (swapOut) {
        swapOut.gameDayActive = false;
        sp.gameDayActive = true;
        sp.gameDayExcludedByUser = undefined;
      }
    }
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 단장 편성 선발 로테이션 고정 토글 (고정 시 감독 추천 일괄 적용이 선발 로테이션을 덮어쓰지 않음)
 */
export function setUserRotationLock(
  career: CareerSave,
  locked: boolean
): CareerSave {
  const next = cloneCareer(career);
  const team = next.teams[next.playerTeamId];
  if (!team) return next;
  team.rotationLockedByUser = locked ? true : undefined;
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * #3: 1군 투수를 선발 로테이션 ↔ 불펜으로 보직 전환
 */
export function togglePitcherRotationSpot(
  career: CareerSave,
  pitcherId: string
): CareerSave {
  const pCur = career.players[pitcherId];
  if (!pCur || pCur.teamId !== career.playerTeamId || pCur.role !== '투수') {
    throw new Error('보직을 변경할 투수를 찾을 수 없습니다.');
  }
  if (pCur.rosterTier !== '1군' || isMilitaryServing(pCur.militaryStatus)) {
    throw new Error('1군 등록 투수만 선발 로테이션 보직을 변경할 수 있습니다.');
  }
  if (pCur.injury && !career.teams[career.playerTeamId].rotationOrder.includes(pitcherId)) {
    throw new Error('부상 중인 투수는 선발 로테이션에 편입할 수 없습니다.');
  }
  const next = cloneCareer(career);
  const team = next.teams[next.playerTeamId];
  const p = next.players[pitcherId];
  const inRot = team.rotationOrder.includes(pitcherId);
  const prevRot = [...team.rotationOrder];
  const prevNormIdx =
    prevRot.length > 0
      ? (((team.nextStarterIdx ?? 0) % prevRot.length) + prevRot.length) % prevRot.length
      : 0;
  const prevNextStarterId = prevRot[prevNormIdx];

  if (inRot) {
    if (team.rotationOrder.length <= 3) {
      throw new Error('선발 로테이션은 최소 3명 이상 유지해야 합니다.');
    }
    team.rotationOrder = team.rotationOrder.filter((id) => id !== pitcherId);
    if (!team.bullpenOrder.includes(pitcherId)) {
      team.bullpenOrder = [pitcherId, ...team.bullpenOrder];
    }
    p.pitchRole = '롱릴리프';
    p.dissatisfaction = Math.min(100, (p.dissatisfaction ?? 20) + 6);
  } else {
    if (team.rotationOrder.length >= 6) {
      throw new Error('선발 로테이션은 최대 6명까지 편성할 수 있습니다. 기존 선발을 먼저 불펜으로 전환하세요.');
    }
    team.bullpenOrder = team.bullpenOrder.filter((id) => id !== pitcherId);
    team.rotationOrder = [...team.rotationOrder, pitcherId];
    p.pitchRole = '선발';
    p.dissatisfaction = Math.max(0, (p.dissatisfaction ?? 20) - 5);
  }

  team.rotationLockedByUser = true;
  if (team.rotationOrder.length > 0) {
    if (next.gamesPlayed === 0 || next.phase === 'OFFSEASON') {
      team.nextStarterIdx = 0;
    } else {
      const keptIdx = prevNextStarterId ? team.rotationOrder.indexOf(prevNextStarterId) : -1;
      team.nextStarterIdx =
        keptIdx >= 0 ? keptIdx : prevNormIdx % team.rotationOrder.length;
    }
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 개별 선수 최적 집중 훈련 추천 로직 (역할·포지션·연령·잠재력·피로도 기반)
 */
export function computeRecommendedTrainingFocus(player: Player): {
  focus: Exclude<TrainingFocus, null>;
  reason: string;
} {
  return recommendTrainingFocus(player);
}

/**
 * 구단 전체 활동 선수(1군·2군·육성·대기)에 추천 집중 훈련을 한 번에 일괄 적용합니다.
 */
export function applyRecommendedTrainingBatch(
  career: CareerSave
): { nextCareer: CareerSave; changedCount: number; summary: string } {
  const next = cloneCareer(career);
  const teamId = next.playerTeamId;
  let changedCount = 0;
  const focusCounts: Record<string, number> = {};

  for (const p of Object.values(next.players)) {
    if (
      p.teamId !== teamId ||
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === '제외후보'
    ) {
      continue;
    }
    const rec = computeRecommendedTrainingFocus(p);
    if (p.trainingFocus !== rec.focus) {
      p.trainingFocus = rec.focus;
      changedCount++;
    }
    focusCounts[rec.focus] = (focusCounts[rec.focus] ?? 0) + 1;
  }

  const breakdown = Object.entries(focusCounts)
    .map(([k, v]) => `${k} ${v}명`)
    .join(' · ');

  const summary =
    changedCount > 0
      ? `선수단 추천 훈련 일괄 배정 완료 (${changedCount}명 변경 · ${breakdown})`
      : `선수단 전원 이미 최적 추천 훈련 배정 상태입니다 (${breakdown})`;

  if (changedCount > 0) {
    next.transactionLogs.unshift({
      id: `tx-train-batch-${Date.now()}`,
      date: getCareerCurrentIsoDate(next),
      type: '육성',
      teamId,
      summary: `추천 훈련 일괄 적용 (${changedCount}명 배정)`,
      detail: breakdown,
    });
  }

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, changedCount, summary };
}

export function acknowledgeChampionEvent(career: CareerSave): CareerSave {
  if (!career.postseason.championEvent) return career;
  const next = cloneCareer(career);
  if (next.postseason.championEvent) {
    next.postseason.championEvent.acknowledged = true;
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

export function swapLineupOrder(
  career: CareerSave,
  indexA: number,
  indexB: number
): CareerSave {
  const next = cloneCareer(career);
  const lineup = next.teams[next.playerTeamId].lineupOrder;
  if (indexA < 0 || indexB < 0 || indexA >= lineup.length || indexB >= lineup.length) return career;
  [lineup[indexA], lineup[indexB]] = [lineup[indexB], lineup[indexA]];
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 타순 직접 이동 (드래그 앤 드롭 · 순번 직접 선택용)
 * - fromIndex 타자를 toIndex로 배치하고 나머지 타순을 자동 정렬하며 포지션 매핑을 보존합니다.
 */
export function reorderLineupOrder(
  career: CareerSave,
  fromIndex: number,
  toIndex: number
): CareerSave {
  const next = cloneCareer(career);
  const team = next.teams[next.playerTeamId];
  const lineup = [...team.lineupOrder];
  if (
    fromIndex < 0 ||
    fromIndex >= lineup.length ||
    toIndex < 0 ||
    toIndex >= lineup.length ||
    fromIndex === toIndex
  ) {
    return next;
  }
  const orderPins = getActiveLineupPins(next, next.playerTeamId).filter(
    (x) => x.order !== undefined && x.playerId !== lineup[fromIndex] && lineup.includes(x.playerId)
  );
  const blocker = orderPins.find((x) => x.order === toIndex + 1);
  if (blocker) {
    throw new Error(
      `${toIndex + 1}번 타순은 ${next.players[blocker.playerId]?.name ?? '다른 선수'} 선수로 고정되어 있습니다. 고정을 먼저 해제해 주세요.`
    );
  }
  // 두 타순 맞바꾸기 (예: 8번 ↔ 2번) — 사이 타자들은 그대로 유지
  const moved = lineup[fromIndex];
  lineup[fromIndex] = lineup[toIndex];
  lineup[toIndex] = moved;
  team.lineupOrder =
    orderPins.length > 0
      ? applyPinnedOrder(
          lineup.map((id) => ({ id })),
          [...orderPins, { playerId: moved, order: toIndex + 1 }]
        ).map((x) => x.id)
      : lineup;
  syncLineupPinsToLineupInPlace(next);
  next.updatedAt = new Date().toISOString();
  return next;
}

export function setLineupSlot(
  career: CareerSave,
  slotIndex: number,
  playerId: string,
  position?: Position
): CareerSave {
  const next = cloneCareer(career);
  const team = next.teams[next.playerTeamId];
  const incoming = next.players[playerId];
  if (!incoming || incoming.teamId !== next.playerTeamId) {
    throw new Error('라인업에 배치할 소속 타자를 찾을 수 없습니다.');
  }
  // 투수로 등록된 투타겸업 선수도 겸업 ON이면 타자로 배치 가능
  if (incoming.role !== '타자' && !isTwoWayAutoDual(incoming)) {
    throw new Error(
      incoming.isTwoWay
        ? `${incoming.name} 선수는 투타 겸업이 꺼져 있습니다. 투타 겸업을 켠 뒤 타자로 배치해 주세요.`
        : '라인업에 배치할 소속 타자를 찾을 수 없습니다.'
    );
  }
  const hitterPos = getEffectiveHitterPrimaryPosition(incoming);
  if (incoming.rosterTier === '육성') {
    throw new Error(`${incoming.name} 선수는 육성선수이므로 정식 등록 전까지 1군 라인업에 출전할 수 없습니다.`);
  }
  if (isMilitaryServing(incoming.militaryStatus)) {
    throw new Error(`${incoming.name} 선수는 상무 복무 중이므로 1군 라인업에 출전할 수 없습니다.`);
  }
  if (incoming.rosterTier !== '1군') {
    throw new Error(`${incoming.name} 선수는 1군 엔트리에 등록된 선수만 선발 라인업에 배치할 수 있습니다.`);
  }

  const oldId = team.lineupOrder[slotIndex];
  const oldSlotPos = oldId ? team.lineupPositions[oldId] ?? next.players[oldId]?.position : undefined;
  const existingIdx = team.lineupOrder.indexOf(playerId);

  if (existingIdx >= 0) {
    [team.lineupOrder[slotIndex], team.lineupOrder[existingIdx]] = [
      team.lineupOrder[existingIdx],
      team.lineupOrder[slotIndex],
    ];
  } else {
    team.lineupOrder[slotIndex] = playerId;
    team.benchOrder = team.benchOrder.filter((id) => id !== playerId);
    if (oldId) {
      delete team.lineupPositions[oldId];
      if (!team.benchOrder.includes(oldId)) team.benchOrder.push(oldId);
    }
    if (!incoming.injury && !incoming.gameDayActive) {
      const limits = getKboFirstTeamRosterLimits(next);
      const activeCnt = Object.values(next.players).filter(
        (x) => x.teamId === next.playerTeamId && x.rosterTier === '1군' && x.gameDayActive
      ).length;
      if (activeCnt < limits.maxGameDayActive) {
        incoming.gameDayActive = true;
      } else if (oldId && next.players[oldId]?.gameDayActive && next.players[oldId].role === '타자') {
        next.players[oldId].gameDayActive = false;
        incoming.gameDayActive = true;
      }
    }
  }

  // Determine target fielding position: explicit position, or slot's previous position / natural position / DH
  const targetPos: Position =
    position ??
    (existingIdx >= 0
      ? team.lineupPositions[playerId] ?? hitterPos
      : oldSlotPos ?? hitterPos);

  if (!ALL_HITTER_LINEUP_POSITIONS.includes(targetPos)) {
    throw new Error(`유효하지 않은 야수 포지션(${targetPos})입니다.`);
  }
  ensurePlayerPositionProficiencyInPlace(incoming);

  // Enforce: NO duplicate positions in the starting 9 (one player per C,1B,2B,3B,SS,LF,CF,RF,DH)
  // 주 포지션과 보조 포지션(및 비상 수비 포지션) 모두 선발 배치 가능하며, 기존 동일 포지션 선수가 있으면 자연스럽게 스왑 시도
  const conflictingId = team.lineupOrder.find((lid) => {
    if (lid === playerId) return false;
    const pos = team.lineupPositions[lid] ?? next.players[lid]?.position;
    return pos === targetPos;
  });

  if (conflictingId) {
    const conflictPlayer = next.players[conflictingId];
    if (getActiveLineupPins(next, next.playerTeamId).some((x) => x.playerId === conflictingId && x.position)) {
      throw new Error(
        `${targetPos} 자리는 ${conflictPlayer?.name ?? '다른 선수'} 선수로 고정되어 있습니다. 고정을 먼저 해제해 주세요.`
      );
    }
    const incomingPrevPos =
      existingIdx >= 0 ? team.lineupPositions[playerId] ?? hitterPos : oldSlotPos;

    // 1) 같은 선발 9명 내부에서 포지션 맞바꾸기 (예: 3B ↔ 1B, SS ↔ 2B, 수비 ↔ DH)
    if (
      conflictPlayer &&
      incomingPrevPos &&
      incomingPrevPos !== targetPos &&
      ALL_HITTER_LINEUP_POSITIONS.includes(incomingPrevPos)
    ) {
      const prevPosOccupied = team.lineupOrder.some((lid) => {
        if (lid === conflictingId || lid === playerId) return false;
        const pos = team.lineupPositions[lid] ?? next.players[lid]?.position;
        return pos === incomingPrevPos;
      });
      if (!prevPosOccupied) {
        team.lineupPositions[conflictingId] = incomingPrevPos;
      } else {
        throw new Error(
          `선발 라인업에 ${targetPos} 포지션(${conflictPlayer.name})이 이미 있습니다. 한 자리에 한 포지션만 배치할 수 있습니다.`
        );
      }
    } else if (conflictPlayer) {
      // 2) 기존 선수의 주 포지션 또는 숙련 보조 포지션 중 비어 있는 자리로 자동 이동 시도
      const candidateAltPositions: Position[] = (
        [
          getEffectiveHitterPrimaryPosition(conflictPlayer),
          ...(conflictPlayer.secondaryPositions ?? []),
          'DH',
        ] as Position[]
      ).filter((cand, idx, arr) => cand !== targetPos && arr.indexOf(cand) === idx);

      const freeAltPos = candidateAltPositions.find((cand) => {
        const occupied = team.lineupOrder.some((lid) => {
          if (lid === conflictingId || lid === playerId) return false;
          const pos = team.lineupPositions[lid] ?? next.players[lid]?.position;
          return pos === cand;
        });
        return !occupied && (cand === 'DH' || getPositionProficiency(conflictPlayer, cand) >= 55);
      });

      if (freeAltPos) {
        team.lineupPositions[conflictingId] = freeAltPos;
      } else {
        throw new Error(
          `선발 라인업에 ${targetPos} 포지션(${conflictPlayer.name})이 이미 배치되어 있습니다. 먼저 기존 선수의 포지션을 비워주세요.`
        );
      }
    }
  }

  team.lineupPositions[playerId] = targetPos;
  syncLineupPinsToLineupInPlace(next, existingIdx < 0 ? oldId : undefined);
  reconcileTeamLineupPositionsInPlace(next, next.playerTeamId, {
    lockedPlayerId: playerId,
    lockedPosition: targetPos,
  });
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * #6: 선발 로테이션 특정 순번 투수와 1군 불펜 투수를 직접 1:1 교체
 */
export function swapRotationWithBullpen(
  career: CareerSave,
  rotationIndex: number,
  bullpenPlayerId: string
): CareerSave {
  const next = cloneCareer(career);
  const team = next.teams[next.playerTeamId];
  if (rotationIndex < 0 || rotationIndex >= team.rotationOrder.length) {
    throw new Error('유효하지 않은 선발 순번입니다.');
  }
  const outgoingId = team.rotationOrder[rotationIndex];
  const incoming = next.players[bullpenPlayerId];
  if (!incoming || incoming.teamId !== next.playerTeamId || incoming.role !== '투수') {
    throw new Error('교체할 투수를 찾을 수 없습니다.');
  }
  if (incoming.rosterTier !== '1군' || isMilitaryServing(incoming.militaryStatus) || incoming.injury) {
    throw new Error('부상·2군·군복무 상태가 아닌 건강한 1군 투수만 선발 로테이션에 투입할 수 있습니다.');
  }
  if (outgoingId === bullpenPlayerId) return next;

  team.rotationLockedByUser = true;
  const existingRotIdx = team.rotationOrder.indexOf(bullpenPlayerId);
  if (existingRotIdx >= 0) {
    const prevNormIdx =
      team.rotationOrder.length > 0
        ? (((team.nextStarterIdx ?? 0) % team.rotationOrder.length) + team.rotationOrder.length) %
          team.rotationOrder.length
        : 0;
    const prevNextStarterId = team.rotationOrder[prevNormIdx];
    [team.rotationOrder[rotationIndex], team.rotationOrder[existingRotIdx]] = [
      team.rotationOrder[existingRotIdx],
      team.rotationOrder[rotationIndex],
    ];
    if (next.gamesPlayed === 0 || next.phase === 'OFFSEASON') {
      team.nextStarterIdx = 0;
    } else if (prevNextStarterId) {
      const keptIdx = team.rotationOrder.indexOf(prevNextStarterId);
      if (keptIdx >= 0) team.nextStarterIdx = keptIdx;
    }
  } else {
    team.rotationOrder[rotationIndex] = bullpenPlayerId;
    team.bullpenOrder = team.bullpenOrder.filter((id) => id !== bullpenPlayerId);
    if (outgoingId && !team.bullpenOrder.includes(outgoingId)) {
      team.bullpenOrder.unshift(outgoingId);
    }
    incoming.pitchRole = '선발';
    if (!incoming.gameDayActive) {
      const limits = getKboFirstTeamRosterLimits(next);
      const activeCnt = Object.values(next.players).filter(
        (x) => x.teamId === next.playerTeamId && x.rosterTier === '1군' && x.gameDayActive
      ).length;
      if (activeCnt < limits.maxGameDayActive) {
        incoming.gameDayActive = true;
      } else if (outgoingId && next.players[outgoingId]?.gameDayActive) {
        next.players[outgoingId].gameDayActive = false;
        incoming.gameDayActive = true;
      }
    }
    incoming.dissatisfaction = Math.max(0, (incoming.dissatisfaction ?? 20) - 5);
    if (outgoingId && next.players[outgoingId]) {
      next.players[outgoingId].pitchRole = '롱릴리프';
      next.players[outgoingId].dissatisfaction = Math.min(
        100,
        (next.players[outgoingId].dissatisfaction ?? 20) + 6
      );
    }
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * #6: 1군 불펜 투수 등판 우선순위 변경
 */
export function reorderBullpen(
  career: CareerSave,
  fromIndex: number,
  toIndex: number
): CareerSave {
  const next = cloneCareer(career);
  const teamId = next.playerTeamId;
  const team = next.teams[teamId];
  const validIds = Object.values(next.players)
    .filter(
      (p) =>
        p.teamId === teamId &&
        p.role === '투수' &&
        p.rosterTier === '1군' &&
        !team.rotationOrder.includes(p.id)
    )
    .map((p) => p.id);
  const bp = [
    ...team.bullpenOrder.filter((id) => validIds.includes(id)),
    ...validIds.filter((id) => !team.bullpenOrder.includes(id)),
  ];
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= bp.length || toIndex >= bp.length || fromIndex === toIndex) {
    team.bullpenOrder = bp;
    return next;
  }
  const [moved] = bp.splice(fromIndex, 1);
  bp.splice(toIndex, 0, moved);
  team.bullpenOrder = bp;
  next.updatedAt = new Date().toISOString();
  return next;
}

export function holdPlayerMeeting(
  career: CareerSave,
  playerId: string,
  approach: '출전보장' | '역할설명' | '격려'
): CareerSave {
  const next = cloneCareer(career);
  const p = next.players[playerId];
  if (!p) return career;

  const curScore = getPlayerDissatisfaction(p);
  if (approach === '출전보장' || approach === '격려') {
    p.dissatisfaction = Math.max(0, curScore - 10);
    p.form = Math.min(5, p.form + 1);
  } else {
    p.dissatisfaction = Math.max(0, curScore - 6);
  }
  syncPlayerMoraleFromDissatisfaction(p);
  next.transactionLogs.unshift({
    id: `tx-talk-${Date.now()}`,
    date: getCurrentCareerDate(next).isoDate,
    type: '면담',
    teamId: next.playerTeamId,
    summary: `${p.name} 선수 면담 (${approach}) → 불만도 ${p.dissatisfaction} (${getDissatisfactionLevel(p.dissatisfaction ?? 0)})`,
  });
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * Exact MLB-KBO Posting Transfer Fee Formula (v4.59):
 * 20% of first $25M + 17.5% of next $25M + 15% of amount over $50M.
 */
export function calculateMlbPostingFeeUsd(guaranteedUsdMillions: number): number {
  const first25 = Math.min(25, guaranteedUsdMillions) * 0.2;
  const next25 = Math.max(0, Math.min(25, guaranteedUsdMillions - 25)) * 0.175;
  const over50 = Math.max(0, guaranteedUsdMillions - 50) * 0.15;
  return Math.round((first25 + next25 + over50) * 1_000_000);
}

export interface MlbPostingReadiness {
  eligible: boolean;
  tier: '유력' | '적합' | '도전적' | '부적합';
  ageSuitability: '최적' | '양호' | '주의' | '부적합';
  recentStatNote?: string;
  acceptanceChancePct: number;
  estimatedGuaranteeRange: string;
  reason: string;
}

function computeRecentPerformanceAdjustmentForMlb(player: Player): { delta: number; label: string } {
  if (player.role === '타자') {
    const bs = player.stats as BatterStats;
    const pa = bs.PA ?? 0;
    if (pa < 120) return { delta: 0, label: '최근 표본 적음(능력치 중심 평가)' };
    const ops = calcOPS(bs) ?? 0.76;
    const avg = calcAVG(bs.H, bs.AB) ?? 0.27;
    const hr = bs.HR ?? 0;
    if (ops >= 0.94 || (ops >= 0.88 && hr >= 26)) {
      return { delta: 4, label: `최근 성적 최상위 (OPS ${ops.toFixed(3)} · ${hr}HR)` };
    }
    if (ops >= 0.85 || avg >= 0.315) {
      return { delta: 2, label: `최근 성적 우수 (OPS ${ops.toFixed(3)})` };
    }
    if (ops < 0.74) {
      return { delta: -5, label: `최근 성적 부진 (OPS ${ops.toFixed(3)})` };
    }
    return { delta: 0, label: `최근 성적 보통 (OPS ${ops.toFixed(3)})` };
  }
  const ps = player.stats as PitcherStats;
  const outs = ps.outs ?? 0;
  if (outs < 120) return { delta: 0, label: '최근 표본 적음(능력치 중심 평가)' };
  const era = calcERA(ps.ER, outs) ?? 3.8;
  const wins = ps.W ?? 0;
  const saves = ps.SV ?? 0;
  if (era <= 2.65 || (era <= 3.05 && (wins >= 14 || saves >= 32))) {
    return { delta: 4, label: `최근 성적 최상위 (ERA ${era.toFixed(2)})` };
  }
  if (era <= 3.35) {
    return { delta: 2, label: `최근 성적 우수 (ERA ${era.toFixed(2)})` };
  }
  if (era >= 4.45) {
    return { delta: -5, label: `최근 성적 부진 (ERA ${era.toFixed(2)})` };
  }
  return { delta: 0, label: `최근 성적 보통 (ERA ${era.toFixed(2)})` };
}

export const KBO_POSTING_SEASON_REG_DAYS = 145;
export const KBO_POSTING_REQUIRED_SEASONS = 7;
export const KBO_POSTING_REQUIRED_REG_DAYS = KBO_POSTING_SEASON_REG_DAYS * KBO_POSTING_REQUIRED_SEASONS; // 1,015일

export function getPlayerPostingQualification(player: Player): {
  qualifiedSeasons: number;
  registrationDays: number;
  meetsSevenSeasonRule: boolean;
} {
  const byRegDays =
    typeof player.registrationDays === 'number'
      ? Math.floor(player.registrationDays / KBO_POSTING_SEASON_REG_DAYS)
      : 0;
  const qualifiedSeasons = Math.max(player.serviceYears ?? 0, byRegDays);
  const registrationDays =
    typeof player.registrationDays === 'number'
      ? Math.max(player.registrationDays, (player.serviceYears ?? 0) * KBO_POSTING_SEASON_REG_DAYS)
      : (player.serviceYears ?? 0) * KBO_POSTING_SEASON_REG_DAYS;
  return {
    qualifiedSeasons,
    registrationDays,
    meetsSevenSeasonRule: qualifiedSeasons >= KBO_POSTING_REQUIRED_SEASONS,
  };
}

export function getMlbPostingCycleSeason(career: CareerSave): number {
  if (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season) {
    return career.season - 1;
  }
  return career.season;
}

/** 이번 시즌 해당 구단의 MLB 포스팅 신청 기록 (성사·결렬·협상중 모두 한도에 포함) */
export function getClubSeasonMlbPostingRecords(
  career: CareerSave,
  teamId: TeamId = career.playerTeamId
): PostingRecord[] {
  const cycleSeason = getMlbPostingCycleSeason(career);
  return (career.postingRecords ?? []).filter((r) => {
    if (r.teamId !== teamId) return false;
    if (r.status === '협상중') return true;
    const recCycle =
      typeof r.cycleSeason === 'number'
        ? r.cycleSeason
        : Number(r.requestedDate?.slice(0, 4) ?? NaN);
    return recCycle === cycleSeason;
  });
}

export function evaluateMlbPostingReadiness(
  player: Player,
  career?: CareerSave
): MlbPostingReadiness {
  const qual = getPlayerPostingQualification(player);
  const alreadyDeparted =
    player.rosterTier === '해외이적' ||
    player.rosterTier === '은퇴' ||
    player.rosterTier === '제외후보';
  const isAlreadyFa = isPlayerActiveFaStatus(player);
  const isIneligibleStatus =
    player.rosterTier === '육성' || isMilitaryServing(player.militaryStatus);
  const attemptedEver = career
    ? hasPlayerAttemptedMlbPosting(career, player)
    : Boolean(player.mlbPostingAttempted);
  const clubSeasonRecords = career ? getClubSeasonMlbPostingRecords(career, player.teamId) : [];
  const postingLimit = career ? getMlbPostingSeasonLimit(career) : 1;
  const clubQuotaUsedByOther =
    clubSeasonRecords.length >= postingLimit && !clubSeasonRecords.some((r) => r.playerId === player.id);

  if (
    player.category !== '국내' ||
    alreadyDeparted ||
    isAlreadyFa ||
    isIneligibleStatus ||
    attemptedEver ||
    clubQuotaUsedByOther ||
    !qual.meetsSevenSeasonRule ||
    player.postingBlockedUntilNextNov ||
    player.postedThisYear
  ) {
    return {
      eligible: false,
      tier: '부적합',
      ageSuitability: player.age >= 33 ? '부적합' : '양호',
      acceptanceChancePct: 0,
      estimatedGuaranteeRange: alreadyDeparted
        ? '해외 진출 완료'
        : isAlreadyFa
        ? 'FA(해외 FA)로 APB 진출'
        : attemptedEver
        ? '포스팅 기사용 · FA 진출'
        : clubQuotaUsedByOther
        ? `시즌 ${postingLimit}회 완료 · FA 진출`
        : player.postedThisYear
        ? '금시즌 공시 완료'
        : '자격 요건 미충족',
      reason: alreadyDeparted
        ? '이미 해외 진출 또는 은퇴한 선수입니다.'
        : isAlreadyFa
        ? 'FA 신분 선수는 포스팅 대신 FA 시장(해외 FA)에서 APB 구단 제안을 받아 직접 진출할 수 있습니다.'
        : attemptedEver
        ? 'APB 포스팅은 선수당 통산 1회만 신청 가능합니다. 추가 APB 진출은 FA(해외 FA) 자격을 통해 진행할 수 있습니다.'
        : clubQuotaUsedByOther
        ? `이번 시즌 구단 APB 포스팅 신청(${postingLimit}회)을 이미 사용했습니다(${clubSeasonRecords.map((r) => r.playerName).join(', ')}). 나머지 선수는 FA(해외 FA)로 APB에 진출할 수 있습니다.`
        : !qual.meetsSevenSeasonRule
        ? `KBO 규약상 1군 등록일수 7시즌(1,015일) 충족 필요 — 현재 ${qual.qualifiedSeasons}시즌(${qual.registrationDays}일)`
        : player.postingBlockedUntilNextNov
        ? '이전 포스팅 협상 결렬로 재신청 불가 — 이후 APB 진출은 FA(해외 FA)로 가능'
        : player.postedThisYear
        ? '이번 시즌 이미 APB 포스팅 공시/협상이 진행 중이거나 완료되었습니다.'
        : '국내 선수만 가능',
    };
  }

  // #7: MLB 포스팅 나이 적합성 + 최근 성적 복합 평가 (만 24~28세 최적, 29~30세 양호, 31~32세 주의, 33세+ 부적합)
  const ageSuitability: MlbPostingReadiness['ageSuitability'] =
    player.age <= 28 ? '최적' : player.age <= 30 ? '양호' : player.age <= 32 ? '주의' : '부적합';
  const recentPerf = computeRecentPerformanceAdjustmentForMlb(player);

  if (player.age >= 33) {
    return {
      eligible: true,
      tier: '부적합',
      ageSuitability: '부적합',
      recentStatNote: recentPerf.label,
      acceptanceChancePct: 0,
      estimatedGuaranteeRange: '입찰 불가 ($0 · 연령 초과)',
      reason: `나이(${player.age}세)가 APB 다년 포스팅 투자 상한(만 32세 이하)을 초과해 빅리그 구단 입찰 불가`,
    };
  }

  // 능력치 + 최근 성적 보정으로 MLB 최상위권 진출 장벽을 현실적으로 엄격하게 유지
  const effectiveAbility = player.ability + recentPerf.delta;
  const ageBonus = player.age <= 27 ? 8 : player.age <= 29 ? 2 : player.age <= 30 ? -8 : player.age === 31 ? -18 : -32;

  if (effectiveAbility >= 88 && player.ability >= 85) {
    return {
      eligible: true,
      tier: player.age >= 31 ? '적합' : '유력',
      ageSuitability,
      recentStatNote: recentPerf.label,
      acceptanceChancePct: Math.max(42, Math.min(88, 76 + ageBonus)),
      estimatedGuaranteeRange: player.age <= 29 ? '$38M ~ $95M (4~6년)' : '$18M ~ $38M (2~3년)',
      reason:
        player.age <= 29
          ? `전성기 나이(${player.age}세) + 리그 최정상급 기량(${player.ability}) · ${recentPerf.label}`
          : `최정상급 기량(${player.ability})이나 나이(${player.age}세) 영향으로 단기·중형 오퍼 예상 (${recentPerf.label})`,
    };
  }
  if (effectiveAbility >= 85 && player.ability >= 83) {
    return {
      eligible: true,
      tier: player.age >= 31 ? '도전적' : '적합',
      ageSuitability,
      recentStatNote: recentPerf.label,
      acceptanceChancePct: Math.max(15, Math.min(54, 42 + ageBonus)),
      estimatedGuaranteeRange: player.age <= 29 ? '$16M ~ $36M (3~4년)' : '$9M ~ $18M (2~3년)',
      reason: `리그 최상위권 빅리그 스카우트 평가 (${player.age}세 · ${recentPerf.label})`,
    };
  }
  if (effectiveAbility >= 83 && player.ability >= 82) {
    const chance = Math.max(0, Math.min(24, 16 + ageBonus));
    return {
      eligible: true,
      tier: chance === 0 ? '부적합' : '도전적',
      ageSuitability,
      recentStatNote: recentPerf.label,
      acceptanceChancePct: chance,
      estimatedGuaranteeRange: chance === 0 ? '입찰 불가 ($0)' : '$6M ~ $14M (1~3년)',
      reason:
        chance === 0
          ? `경계선 평가(능력치 ${player.ability})와 연령(${player.age}세) 부담으로 APB 입찰 구단 없음`
          : `경계선 평가(능력치 ${player.ability} · ${player.age}세 · ${recentPerf.label}) — 무응찰·협상결렬 위험 높음`,
    };
  }
  return {
    eligible: true,
    tier: '부적합',
    ageSuitability,
    recentStatNote: recentPerf.label,
    acceptanceChancePct: 0,
    estimatedGuaranteeRange: '입찰 불가 ($0)',
    reason: `APB 빅리그 스카우트 최상위 기준(능력치 82 이상 · 종합 83 이상) 미달 (능력치 ${player.ability} · ${recentPerf.label}) — 공시 시 무응찰 결렬`,
  };
}

export function submitMlbPosting(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (career.phase === 'REGULAR_SEASON' || career.phase === 'POSTSEASON') {
    throw new Error(
      'APB 포스팅 공시는 정규시즌·포스트시즌 종료 후 오프시즌(11월~개막 전)에만 신청할 수 있습니다.'
    );
  }
  const p = career.players[playerId];
  if (!p || p.teamId !== career.playerTeamId) throw new Error('선수를 찾을 수 없습니다.');
  if (p.category !== '국내') throw new Error('국내 선수만 APB 포스팅 신청이 가능합니다.');
  if (p.rosterTier === '해외이적' || p.rosterTier === '은퇴' || p.rosterTier === '제외후보') {
    throw new Error(`${p.name} 선수는 이미 해외 진출·은퇴 또는 웨이버/방출 상태입니다.`);
  }
  if (p.rosterTier === '육성') {
    throw new Error(`${p.name} 선수는 육성선수 신분으로 APB 포스팅 신청 대상이 아닙니다.`);
  }
  if (isMilitaryServing(p.militaryStatus)) {
    throw new Error(`${p.name} 선수는 현재 군 복무 중이므로 APB 포스팅을 신청할 수 없습니다.`);
  }
  if (isPlayerActiveFaStatus(p)) {
    throw new Error(
      `${p.name} 선수는 현재 FA 신분입니다. 포스팅(구단 승인·이적료) 대상이 아니며, [계약 · FA → FA 시장]에서 국내/해외 FA로 진행해야 합니다.`
    );
  }
  const existingActive = (career.postingRecords ?? []).find(
    (r) => r.playerId === playerId && r.status === '협상중'
  );
  if (existingActive) {
    throw new Error(`${p.name} 선수는 이미 APB 포스팅 협상이 진행 중입니다. (중복 공시 불가)`);
  }
  const cycleSeason = getMlbPostingCycleSeason(career);
  const existingSignedThisSeason = (career.postingRecords ?? []).find(
    (r) =>
      r.playerId === playerId &&
      r.status === '계약성사' &&
      ((r.cycleSeason ?? Number(r.requestedDate?.slice(0, 4) ?? NaN)) === cycleSeason ||
        r.requestedDate?.startsWith(`${career.season}-`))
  );
  if (existingSignedThisSeason) {
    throw new Error(`${p.name} 선수는 이미 이번 시즌 APB 포스팅 계약이 성사되었습니다.`);
  }
  if (hasPlayerAttemptedMlbPosting(career, p)) {
    throw new Error(
      `${p.name} 선수는 이미 APB 포스팅을 신청한 이력이 있습니다. APB 포스팅은 1회만 신청 가능하며, 이후 APB 진출은 FA(해외 FA)로 진행할 수 있습니다.`
    );
  }
  const clubSeasonRecords = getClubSeasonMlbPostingRecords(career, career.playerTeamId);
  const postingLimit = getMlbPostingSeasonLimit(career);
  if (clubSeasonRecords.length >= postingLimit) {
    throw new Error(
      `이번 시즌 APB 포스팅 신청 기회(${postingLimit}회)를 이미 사용했습니다 (${clubSeasonRecords.map((r) => r.playerName).join(', ')}). 나머지 선수는 FA 자격을 취득해 [FA 시장]에서 해외 FA로 APB에 진출할 수 있습니다.`
    );
  }
  const qual = getPlayerPostingQualification(p);
  if (!qual.meetsSevenSeasonRule) {
    throw new Error(
      `${p.name} 선수는 1군 등록일수 ${qual.qualifiedSeasons}시즌(${qual.registrationDays}일/1,015일)으로 KBO 포스팅 자격(7시즌) 미달입니다.`
    );
  }
  if (p.postingBlockedUntilNextNov) {
    throw new Error(
      `${p.name} 선수는 이전 포스팅 협상 결렬 이력이 있어 재신청이 불가합니다. 이후 APB 진출은 FA(해외 FA)로 진행할 수 있습니다.`
    );
  }
  if (p.postedThisYear) {
    throw new Error(`${p.name} 선수는 이번 시즌 이미 APB 포스팅 공시를 진행했습니다. (동일 시즌 중복 공시 불가)`);
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const rng = new SeededRng(next.rngState);
  const readiness = evaluateMlbPostingReadiness(p, career);
  const acceptedByMlb = readiness.acceptanceChancePct > 0 && rng.next() * 100 < readiness.acceptanceChancePct;

  if (!acceptedByMlb) {
    const rejectionReason =
      p.age >= 33
        ? `APB 30개 구단 연령 기준 초과(${p.age}세) — 장기 투자 메리트 부족으로 무응찰 거절`
        : p.ability < 82
        ? `APB 30개 구단 스카우트 기준(능력치 82 이상) 미달 — 현재 능력치 ${p.ability}로는 빅리그 로스터 경쟁력 부족으로 입찰 구단 없음`
        : `APB 구단 시장 수요 부족 및 연령(${p.age}세)·계약 규모 이견으로 30일 협상 창 내 정식 오퍼 미접수`;

    const failedRec: PostingRecord = {
      id: `post-${p.id}-${Date.now()}`,
      playerId: p.id,
      playerName: p.name,
      teamId: p.teamId,
      cycleSeason,
      requestedDate: `${cycleSeason}-11-05`,
      announcedDate: `${cycleSeason}-11-06 08:00 EST`,
      deadlineDate: `${cycleSeason}-12-06 17:00 EST`,
      offers: [],
      status: '협상결렬',
      feePaidUsd: 0,
      rejectionReason,
    };
    next.postingRecords.unshift(failedRec);
    next.players[playerId].postedThisYear = true;
    next.players[playerId].mlbPostingAttempted = true;
    next.players[playerId].postingRequested = false;
    next.players[playerId].postingBlockedUntilNextNov = true;
    next.transactionLogs.unshift({
      id: `tx-post-reject-${Date.now()}`,
      date: `${cycleSeason}-11-06`,
      type: '포스팅',
      teamId: next.playerTeamId,
      summary: `${p.name}(${p.age}세) APB 포스팅 거절(협상 결렬) · 능력치 ${p.ability} (이후 FA로 APB 도전 가능)`,
      detail: rejectionReason,
    });
    next.rngState = rng.getState();
    next.version = bumpVersion(next.version);
    next.updatedAt = new Date().toISOString();
    return { nextCareer: next, backupSnapshot };
  }

  // #8: 현실적인 KBO→MLB 포스팅 계약 규모 ($6M ~ $105M)
  const maxOffers = p.ability >= 88 && p.age <= 28 ? 3 : p.ability >= 85 ? 2 : 1;
  const numOffers = rng.int(1, maxOffers);
  const shuffledClubs = rng.shuffle(MLB_CLUBS).slice(0, numOffers);
  const ageMultiplier = p.age <= 26 ? 1.18 : p.age <= 29 ? 1.02 : p.age <= 30 ? 0.84 : 0.64;

  const offers: PostingOffer[] = shuffledClubs.map((club) => {
    let rawM = 10;
    if (p.ability >= 88) {
      rawM = 46 + (p.ability - 88) * 8.5 + rng.int(4, 18);
    } else if (p.ability >= 85) {
      rawM = 22 + (p.ability - 85) * 6 + rng.int(2, 10);
    } else if (p.ability >= 83) {
      rawM = 12 + (p.ability - 83) * 3.5 + rng.int(1, 6);
    } else {
      rawM = 7 + (p.ability - 82) * 2 + rng.int(1, 4);
    }
    const baseM = Math.max(6, Math.min(105, Math.round(rawM * ageMultiplier)));
    const years =
      p.age >= 32
        ? rng.int(2, 3)
        : baseM >= 60
        ? rng.int(5, 6)
        : baseM >= 28
        ? rng.int(3, 4)
        : rng.int(2, 3);
    return {
      mlbTeam: club,
      years,
      guaranteedUsdMillions: baseM,
      postingFeeUsd: calculateMlbPostingFeeUsd(baseM),
    };
  });

  const rec: PostingRecord = {
    id: `post-${p.id}-${Date.now()}`,
    playerId: p.id,
    playerName: p.name,
    teamId: p.teamId,
    cycleSeason,
    requestedDate: `${cycleSeason}-11-05`,
    announcedDate: `${cycleSeason}-11-06 08:00 EST`,
    deadlineDate: `${cycleSeason}-12-06 17:00 EST`,
    offers,
    status: '협상중',
    feePaidUsd: 0,
  };

  next.postingRecords.unshift(rec);
  next.players[playerId].postedThisYear = true;
  next.players[playerId].mlbPostingAttempted = true;
  next.players[playerId].postingRequested = false;
  next.transactionLogs.unshift({
    id: `tx-post-${Date.now()}`,
    date: `${cycleSeason}-11-06`,
    type: '포스팅',
    teamId: next.playerTeamId,
    summary: `${p.name} APB 포스팅 공시 완료 (${readiness.tier} 평가 · 오퍼 ${offers.length}건 접수 · 시즌 한도 ${clubSeasonRecords.length + 1}/${postingLimit}회 사용)`,
  });

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function resolveMlbPosting(
  career: CareerSave,
  postingId: string,
  acceptedOfferIndex: number | null // null => reject / expire
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const rec = next.postingRecords.find((r) => r.id === postingId);
  if (!rec || rec.status !== '협상중') throw new Error('협상 중인 포스팅 건을 찾을 수 없습니다.');
  if (rec.teamId !== next.playerTeamId) {
    throw new Error('현재 소속 구단의 APB 포스팅 건만 처리할 수 있습니다.');
  }

  const p = next.players[rec.playerId];
  const resolvedDate = getCareerCurrentIsoDate(next);
  const recCycleSeason = rec.cycleSeason ?? getMlbPostingCycleSeason(next);
  if (acceptedOfferIndex === null) {
    rec.status = '협상결렬';
    rec.rejectionReason = '구단/선수 협상 조건 미합의로 30일 마감 시한 만료';
    if (p) {
      p.postingBlockedUntilNextNov = true;
      p.mlbPostingAttempted = true;
    }
    next.transactionLogs.unshift({
      id: `tx-post-fail-${Date.now()}`,
      date: resolvedDate,
      type: '포스팅',
      teamId: next.playerTeamId,
      summary: `${rec.playerName} APB 포스팅 협상 만료/결렬 → 원소속 잔류 (재포스팅 불가 · 이후 FA로 APB 진출 가능)`,
    });
  } else {
    if (next.phase === 'REGULAR_SEASON' || next.phase === 'POSTSEASON') {
      throw new Error('APB 포스팅 계약 수락은 정규시즌·포스트시즌 종료 후 오프시즌에만 가능합니다.');
    }
    const offer = rec.offers[acceptedOfferIndex];
    if (!offer) throw new Error('유효하지 않은 APB 제안입니다.');
    const recYear = rec.requestedDate?.slice(0, 4) ?? String(recCycleSeason);
    const alreadySignedDuplicate = next.postingRecords.some(
      (r) =>
        r.id !== rec.id &&
        r.playerId === rec.playerId &&
        r.status === '계약성사' &&
        (r.requestedDate?.slice(0, 4) ?? String(recCycleSeason)) === recYear
    );
    if ((p && p.rosterTier === '해외이적') || alreadySignedDuplicate) {
      throw new Error(`${rec.playerName} 선수는 이미 APB 포스팅 계약이 확정되어 중복 계약을 수락할 수 없습니다.`);
    }
    if (
      !p ||
      p.teamId !== next.playerTeamId ||
      (p.rosterTier !== '1군' && p.rosterTier !== '2군') ||
      isMilitaryServing(p.militaryStatus)
    ) {
      throw new Error(
        `${rec.playerName} 선수가 현재 우리 구단 현역(1군·2군) 로스터 소속이 아니므로 APB 포스팅 계약을 수락할 수 없습니다.`
      );
    }
    rec.status = '계약성사';
    rec.acceptedOffer = offer;
    rec.feePaidUsd = offer.postingFeeUsd;
    rec.fundsClaimedToCash = false;

    // 기존 세이브에 동일 선수의 중복 '협상중' 포스팅 레코드가 남아 있더라도 즉시 자동 종료해 중복 계약·이적료 수령 원천 차단
    for (const other of next.postingRecords) {
      if (other.id !== rec.id && other.playerId === rec.playerId && other.status === '협상중') {
        other.status = '협상결렬';
        other.feePaidUsd = 0;
        other.offers = [];
        other.rejectionReason = '동일 선수의 APB 포스팅 계약이 이미 성사되어 중복 공시가 자동 종료되었습니다.';
      }
    }

    if (p) {
      const fromTeamId = p.teamId;
      const faCycleSeason = getFaMarketCycleSeason(next);
      const contractStartSeason = faCycleSeason;
      const postingDate = resolvedDate;

      p.formerTeamId = fromTeamId;
      p.rosterTier = '해외이적';
      p.signedAsFaSeason = faCycleSeason;
      const guaranteedUsdRaw = Math.round(offer.guaranteedUsdMillions * 1_000_000);
      p.contract = {
        ...p.contract,
        status: '확정',
        currency: 'USD',
        years: offer.years,
        yearsRemaining: offer.years,
        annualSalary: Math.round(guaranteedUsdRaw / Math.max(1, offer.years)),
        signingBonus: 0,
        totalValue: guaranteedUsdRaw,
        startSeason: contractStartSeason,
        endSeason: contractStartSeason + Math.max(1, offer.years) - 1,
        isFAEligible: false,
        pendingExtension: undefined,
        incentiveTarget: undefined,
        incentiveTotalBillion: undefined,
        incentiveBonusBillion: undefined,
        incentivePaid: false,
        optionBonusPaidBillion: 0,
        note: `${recCycleSeason} APB 포스팅 진출 (${offer.mlbTeam} ${offer.years}년 $${offer.guaranteedUsdMillions}M)`,
      };
      if (next.faCompetition?.negotiations?.[p.id]) {
        const faNeg = next.faCompetition.negotiations[p.id];
        faNeg.status = '계약완료';
        faNeg.mlbStatus = 'MLB진출확정';
        faNeg.signedMlbTeam = offer.mlbTeam;
        faNeg.signedMlbUsdMillions = offer.guaranteedUsdMillions;
        faNeg.signedYears = offer.years;
        faNeg.closedDate = postingDate;
        faNeg.bids = [];
        faNeg.pendingWinnerTeamId = undefined;
        faNeg.mlbOffer = undefined;
      }
      detachDepartedPlayerFromClubInPlace(next, p, fromTeamId);
      syncActingCaptainInPlace(next, fromTeamId);
      reconcileTeamLineupPositionsInPlace(next, fromTeamId);

      // #2: Record exported KBO star in MLB tracker & publish MLB news
      recordMlbExportPlayer(
        next,
        p,
        offer.mlbTeam,
        offer.years,
        offer.guaranteedUsdMillions,
        postingDate,
        '포스팅',
        '메이저계약',
        contractStartSeason
      );
      pushNews(next, {
        date: postingDate,
        category: 'MLB소식',
        headline: `[APB 진출 확정] ${KBO_TEAMS[fromTeamId].shortName} ${p.name}, ${offer.mlbTeam} ${offer.years}년 $${offer.guaranteedUsdMillions}M 계약!`,
        body: `${p.name}(${p.position}) 선수가 포스팅 시스템을 통해 ${offer.mlbTeam} 입단을 확정 지었습니다. 구단은 이적료 $${offer.postingFeeUsd.toLocaleString()}를 수령하게 됩니다.`,
        teamId: fromTeamId,
        isHighlight: true,
        fanSentimentImpact: 3,
      });
    }

    next.transactionLogs.unshift({
      id: `tx-post-ok-${Date.now()}`,
      date: resolvedDate,
      type: '포스팅',
      teamId: next.playerTeamId,
      summary: `${rec.playerName} → ${offer.mlbTeam} 계약 승인 (${offer.years}년 $${offer.guaranteedUsdMillions}M · 이적료 $${offer.postingFeeUsd.toLocaleString()})`,
      detail: '외화 이적료 정산 버튼을 누르면 환산 원화가 구단 운영 자금에 즉시 편입됩니다.',
    });
  }

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * Converts settled MLB posting transfer fee USD into KRW (1,350 KRW/USD) and adds it to usable club cash balance.
 */
export function claimPostingFeeToCash(
  career: CareerSave,
  postingId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFinanceSubfields(next);

  const rec = next.postingRecords.find((r) => r.id === postingId);
  if (!rec || rec.status !== '계약성사' || rec.feePaidUsd <= 0) {
    throw new Error('정산 가능한 APB 포스팅 이적료 건이 없습니다.');
  }
  if (rec.teamId !== next.playerTeamId) {
    throw new Error('현재 소속 구단의 포스팅 이적료만 구단 자금으로 편입할 수 있습니다.');
  }
  if (rec.fundsClaimedToCash) {
    throw new Error('이미 구단 운영 자금으로 정산 완료된 이적료입니다.');
  }
  const recYear = rec.requestedDate?.slice(0, 4) ?? String(next.season);
  const alreadyClaimedForPlayer = next.postingRecords.some(
    (r) =>
      r.id !== rec.id &&
      r.playerId === rec.playerId &&
      r.fundsClaimedToCash &&
      (r.requestedDate?.slice(0, 4) ?? String(next.season)) === recYear
  );
  if (alreadyClaimedForPlayer) {
    throw new Error(`${rec.playerName} 선수의 포스팅 이적료는 이미 정산 완료되어 중복 수령할 수 없습니다.`);
  }

  if (next.finances.cashBalanceBillion === null) {
    const baseCash = TEAM_STARTING_CASH_BILLION[next.playerTeamId] ?? 150;
    const directCashPaid = Number(
      (
        Math.max(0, next.finances.krwCashPaidBillion || 0) +
        usdToKrwBillion(Math.max(0, next.finances.usdCashPaid || 0))
      ).toFixed(2)
    );
    const priorCashSpent = Math.max(directCashPaid, Math.max(0, next.finances.seasonExpenseBillion || 0));
    const priorCashReceived = Math.max(0, next.finances.seasonRevenueBillion || 0);
    next.finances.cashBalanceBillion = Number(
      Math.max(0, baseCash + priorCashReceived - priorCashSpent).toFixed(2)
    );
    next.finances.startingCashBillion = baseCash;
  }

  const convertedBillion = Number(((rec.feePaidUsd * 1350) / 100_000_000).toFixed(2));
  next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion + convertedBillion).toFixed(2));
  if (next.finances.cashBalanceBillion >= 0) {
    next.finances.spendingFrozenReason = null;
    next.finances.cumulativeDeficitBillion = 0;
  }
  next.finances.postingRevenueBillion = Number(((next.finances.postingRevenueBillion ?? 0) + convertedBillion).toFixed(2));
  next.finances.seasonRevenueBillion = Number((next.finances.seasonRevenueBillion + convertedBillion).toFixed(2));

  rec.fundsClaimedToCash = true;
  rec.convertedCashBillion = convertedBillion;
  autoSettleUnpaidObligationsInPlace(next, { dateIso: getCareerCurrentIsoDate(next) });

  next.transactionLogs.unshift({
    id: `tx-post-cash-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '재정',
    teamId: next.playerTeamId,
    summary: `APB 포스팅 이적료 자금 편입: ${rec.playerName} (+${convertedBillion.toFixed(2)}억 원)`,
    detail: `$${rec.feePaidUsd.toLocaleString()} × 1,350원 환산 정산 · 시설 투자/FA 영입/미지급금 상환 사용 가능`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

function ensureFinanceSubfields(career: CareerSave): void {
  if (career.finances.ticketRevenueBillion === undefined) career.finances.ticketRevenueBillion = 0;
  if (career.finances.uniformRevenueBillion === undefined) career.finances.uniformRevenueBillion = 0;
  if (career.finances.sponsorRevenueBillion === undefined) career.finances.sponsorRevenueBillion = 0;
  if (career.finances.operatingExpenseBillion === undefined) career.finances.operatingExpenseBillion = 0;
  if (career.finances.postingRevenueBillion === undefined) career.finances.postingRevenueBillion = 0;
  if (career.finances.sponsor === undefined) career.finances.sponsor = null;
  if (!career.finances.investments) career.finances.investments = { ...DEFAULT_INVESTMENTS };
}

export function initializeStartingFunds(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (career.finances.cashBalanceBillion !== null) {
    return { nextCareer: career, backupSnapshot: career };
  }
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFinanceSubfields(next);
  const baseCash = TEAM_STARTING_CASH_BILLION[next.playerTeamId] ?? 150;
  const directCashPaid = Number(
    (
      Math.max(0, next.finances.krwCashPaidBillion || 0) +
      usdToKrwBillion(Math.max(0, next.finances.usdCashPaid || 0))
    ).toFixed(2)
  );
  const priorCashSpent = Math.max(directCashPaid, Math.max(0, next.finances.seasonExpenseBillion || 0));
  const priorCashReceived = Math.max(0, next.finances.seasonRevenueBillion || 0);
  next.finances.cashBalanceBillion = Number(
    Math.max(0, baseCash + priorCashReceived - priorCashSpent).toFixed(2)
  );
  next.finances.startingCashBillion = baseCash;

  const initDate = getCareerCurrentIsoDate(next);
  const autoRes = autoSettleUnpaidObligationsInPlace(next, {
    dateIso: initDate,
    logSummary: false,
  });

  next.transactionLogs.unshift({
    id: `tx-fund-init-${Date.now()}`,
    date: initDate,
    type: '재정',
    teamId: next.playerTeamId,
    summary: `구단 기본 운영자금 편성 완료 (+${baseCash.toFixed(1)}억 원)`,
    detail:
      autoRes.settledCount > 0
        ? `기존 미지급 계약 의무 ${autoRes.settledCount}건 자동 정산 완료 (잔액 ${next.finances.cashBalanceBillion?.toFixed(2)}억 원) · 스폰서/시설 투자 활성화`
        : '스폰서 체결, 티켓/유니폼 판매 수익 적립 및 구단 시설 투자가 활성화되었습니다.',
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export interface SponsorNegotiationOptions {
  contractYears?: 1 | 2 | 3;
  focus?: '균형' | '계약금' | '승리보너스' | '관중보너스';
}

export function previewNegotiatedSponsorTerms(
  base: (typeof CORPORATE_SPONSORS)[number],
  options?: SponsorNegotiationOptions
) {
  const years = options?.contractYears ?? base.contractYears ?? 2;
  const focus = options?.focus ?? '균형';
  const baseYears = base.contractYears ?? 2;

  // Term multiplier relative to sponsor's default term
  const yearSignMult = years === baseYears ? 1 : years === 1 ? 0.65 : years === 2 ? 1.0 : 1.38;
  let signMult = yearSignMult;
  let seriesMult = 1;
  let winMult = 1;
  let attMult = 1;
  let merchDelta = 0;

  if (focus === '계약금') {
    signMult *= 1.22;
    seriesMult *= 0.88;
    winMult *= 0.9;
  } else if (focus === '승리보너스') {
    signMult *= 0.82;
    winMult *= 1.35;
    seriesMult *= 0.95;
  } else if (focus === '관중보너스') {
    signMult *= 0.85;
    attMult *= 1.45;
    merchDelta += 4;
  }

  return {
    ...base,
    signingBonusBillion: Number((base.signingBonusBillion * signMult).toFixed(2)),
    perSeriesBonusBillion: Number((base.perSeriesBonusBillion * seriesMult).toFixed(2)),
    winBonusBillion: Number((base.winBonusBillion * winMult).toFixed(2)),
    attendanceBonusBillion: Number(((base.attendanceBonusBillion ?? 0.2) * attMult).toFixed(2)),
    merchBoostPct: base.merchBoostPct + merchDelta,
    contractYears: years,
    yearsRemaining: years,
    status: '계약중' as const,
    negotiationFocus: focus,
  };
}

export function negotiateCorporateSponsor(
  career: CareerSave,
  sponsorId: string,
  options?: SponsorNegotiationOptions
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const target = CORPORATE_SPONSORS.find((s) => s.id === sponsorId);
  if (!target) {
    throw new Error('선택한 스폰서 기업 정보를 찾을 수 없습니다.');
  }
  const prev = career.finances.sponsor;
  if (prev && prev.id === sponsorId && prev.status !== '만료') {
    throw new Error(`이미 ${target.name} 스폰서와 계약 중입니다.`);
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFinanceSubfields(next);

  const prevSponsor = next.finances.sponsor;
  if (next.finances.cashBalanceBillion === null) {
    const baseCash = TEAM_STARTING_CASH_BILLION[next.playerTeamId] ?? 150;
    const directCashPaid = Number(
      (
        Math.max(0, next.finances.krwCashPaidBillion || 0) +
        usdToKrwBillion(Math.max(0, next.finances.usdCashPaid || 0))
      ).toFixed(2)
    );
    const priorCashSpent = Math.max(directCashPaid, Math.max(0, next.finances.seasonExpenseBillion || 0));
    const priorCashReceived = Math.max(0, next.finances.seasonRevenueBillion || 0);
    next.finances.cashBalanceBillion = Number(
      Math.max(0, baseCash + priorCashReceived - priorCashSpent).toFixed(2)
    );
    next.finances.startingCashBillion = baseCash;
  }

  const negotiated = previewNegotiatedSponsorTerms(target, options);
  const isRenewalOrFresh = !prevSponsor || prevSponsor.status === '만료';
  const bonusDelta = isRenewalOrFresh
    ? negotiated.signingBonusBillion
    : Number((negotiated.signingBonusBillion - prevSponsor.signingBonusBillion).toFixed(2));

  if (next.finances.cashBalanceBillion + bonusDelta < 0) {
    throw new Error(
      `스폰서 변경 차액(${Math.abs(bonusDelta).toFixed(1)}억) 정산을 위한 보유 현금이 부족합니다.`
    );
  }

  next.finances.cashBalanceBillion = Number(
    (next.finances.cashBalanceBillion + bonusDelta).toFixed(2)
  );
  if (next.finances.cashBalanceBillion >= 0) {
    next.finances.spendingFrozenReason = null;
    next.finances.cumulativeDeficitBillion = 0;
  }
  next.finances.sponsorRevenueBillion = Math.max(
    0,
    Number(((next.finances.sponsorRevenueBillion ?? 0) + bonusDelta).toFixed(2))
  );
  next.finances.seasonRevenueBillion = Math.max(
    0,
    Number((next.finances.seasonRevenueBillion + bonusDelta).toFixed(2))
  );

  const today = getCareerCurrentIsoDate(next);
  next.finances.sponsor = {
    ...negotiated,
    signedDate: today,
  };
  if (bonusDelta > 0) {
    autoSettleUnpaidObligationsInPlace(next, { dateIso: today });
  }

  next.transactionLogs.unshift({
    id: `tx-sponsor-${Date.now()}`,
    date: today,
    type: '재정',
    teamId: next.playerTeamId,
    summary: `메인 스폰서 ${prevSponsor?.status === '만료' ? '재계약' : '체결'}: ${target.name} ${negotiated.contractYears}년 (${bonusDelta >= 0 ? `+${bonusDelta.toFixed(1)}` : bonusDelta.toFixed(1)}억 원)`,
    detail: `[${negotiated.negotiationFocus} 협상] 시리즈 ${negotiated.perSeriesBonusBillion}억 + 승리 ${negotiated.winBonusBillion}억 + 관중 ${negotiated.attendanceBonusBillion}억 · 유니폼 +${negotiated.merchBoostPct}%`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function selectCorporateSponsor(
  career: CareerSave,
  sponsorId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  return negotiateCorporateSponsor(career, sponsorId, { focus: '균형' });
}

export function upgradeClubFacility(
  career: CareerSave,
  facilityKey: keyof ClubInvestments
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (career.finances.cashBalanceBillion === null) {
    throw new Error('먼저 구단 기본 운영자금을 편성하세요.');
  }
  const def = FACILITY_UPGRADES.find((f) => f.key === facilityKey);
  if (!def) {
    throw new Error('유효하지 않은 시설 투자 항목입니다.');
  }

  const currentInvestments = career.finances.investments ?? DEFAULT_INVESTMENTS;
  const currentLevel = currentInvestments[facilityKey] ?? 1;
  if (currentLevel >= 5) {
    throw new Error(`${def.name}은(는) 이미 최고 레벨(Lv.5)입니다.`);
  }
  if (career.finances.facilityUpgradeSeasons?.[facilityKey] === career.season) {
    throw new Error(
      `${def.name}은(는) ${career.season}시즌 증축을 이미 완료했습니다. 시설별 증축은 시즌당 최대 1단계까지 가능합니다.`
    );
  }

  const nextLevel = currentLevel + 1;
  const cost = def.costsByNextLevel[nextLevel];
  if (career.finances.cashBalanceBillion < cost) {
    throw new Error(
      `보유 현금(${career.finances.cashBalanceBillion.toFixed(2)}억)이 부족합니다 (필요: ${cost}억 원).`
    );
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFinanceSubfields(next);

  next.finances.cashBalanceBillion = Number(
    ((next.finances.cashBalanceBillion ?? 0) - cost).toFixed(2)
  );
  next.finances.seasonExpenseBillion = Number(
    (next.finances.seasonExpenseBillion + cost).toFixed(2)
  );
  next.finances.investments![facilityKey] = nextLevel;
  next.finances.facilityUpgradeSeasons = {
    ...(next.finances.facilityUpgradeSeasons ?? {}),
    [facilityKey]: next.season,
  };
  if (next.finances.facilityCondition) {
    const condKey =
      facilityKey === 'stadiumLevel'
        ? 'stadium'
        : facilityKey === 'academyLevel'
        ? 'academy'
        : facilityKey === 'medicalLevel'
        ? 'medical'
        : 'marketing';
    next.finances.facilityCondition[condKey] = Math.min(
      100,
      Number(((next.finances.facilityCondition[condKey] ?? 85) + 15).toFixed(1))
    );
  }

  if (facilityKey === 'stadiumLevel' || facilityKey === 'marketingLevel') {
    const t = next.teams[next.playerTeamId];
    t.popularity = Math.min(100, t.popularity + 2);
  }

  next.transactionLogs.unshift({
    id: `tx-invest-${facilityKey}-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '재정',
    teamId: next.playerTeamId,
    summary: `시설 투자 실행: ${def.name} Lv.${currentLevel} → Lv.${nextLevel} (-${cost}억 원)`,
    detail: def.effectPerLevel,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function setTicketPricePolicy(
  career: CareerSave,
  policy: TicketPricePolicy
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);
  next.finances.ticketPricePolicy = policy;
  // 신규 스타디움 시스템의 좌석별 입장권 단가도 즉시 동기화 (저가 0.85x · 표준 1.00x · 프리미엄 1.22x)
  const sys = ensureStadiumSystemInPlace(next);
  const ops = sys.teamOps[next.playerTeamId];
  if (ops) {
    const mult = policy === '저가' ? 0.85 : policy === '프리미엄' ? 1.22 : 1.0;
    for (const tier of TICKET_SEAT_TIERS) {
      const scaled = Math.round((tier.defaultPriceKrw * mult) / 500) * 500;
      ops.pricing.basePricesKrw[tier.key] = Math.max(
        tier.minPriceKrw,
        Math.min(tier.maxPriceKrw, scaled)
      );
    }
  }
  next.transactionLogs.unshift({
    id: `tx-ticket-pol-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '재정',
    teamId: next.playerTeamId,
    summary: `홈 구장 티켓 가격 정책 변경: [${policy}]`,
    detail: '다음 3연전 홈 경기부터 티켓 객단가, 관중 점유율, 팬 여론에 즉시 반영됩니다.',
  });
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 기존 세이브 보정 및 새 시즌 차기 드래프트 동기화:
 * - 현재 시즌(career.season)에 열려야 할 공식 신인 드래프트(career.season + 1)가
 *   이전 패치 버그 등으로 직전 연도 완료 상태(ds.season <= career.season && ds.completed)에 머물러 있으면
 *   즉시 차기 연도 드래프트 보드(순위 + 1R 제재 + 트레이드 지명권 + 유망주 풀)를 생성합니다.
 */
export function syncUpcomingSeasonDraftState(career: CareerSave): {
  nextCareer: CareerSave;
  upgraded: boolean;
} {
  // 제11구단 창단 개막 준비 단계(EXPANSION_SETUP)에서는 2027 창단 드래프트 완료 직후 2028 드래프트로 즉시 덮어쓰지 않음
  // (2027 정규시즌 개막 전환 시 launchExpansion2027RegularSeason에서 2028 드래프트로 전환)
  if (career.phase === 'EXPANSION_SETUP') {
    return { nextCareer: career, upgraded: false };
  }
  const ds = career.draftState;
  const targetDraftClassYear = career.season + 1;
  if (!ds || !ds.completed || ds.season > career.season) {
    return { nextCareer: career, upgraded: false };
  }
  const next = cloneCareer(career);
  const activeTeams = getActiveTeamIds(next);
  const baseOrder =
    next.nextSeasonDraftOrder && next.nextSeasonDraftOrder.length === activeTeams.length
      ? [...next.nextSeasonDraftOrder]
      : next.gamesLedger.length > 0
      ? computeReverseDraftOrder(next)
      : ds.draftOrder && ds.draftOrder.length === activeTeams.length
      ? [...ds.draftOrder]
      : [...activeTeams];

  if (Array.isArray(next.tradedDraftPicks)) {
    next.tradedDraftPicks = next.tradedDraftPicks.filter(
      (t) => t.targetDraftSeason === undefined || t.targetDraftSeason >= targetDraftClassYear
    );
  }

  const penaltyRes = applyCompetitiveBalanceDraftPenalties(next, targetDraftClassYear, baseOrder);
  next.draftClassYear = targetDraftClassYear;
  next.draftState = createFreshDraftState(
    targetDraftClassYear,
    next.seed + targetDraftClassYear,
    penaltyRes.baseOrder,
    {
      isExpansion11: isExpansionCareer(next),
      round1OrderOverride: penaltyRes.penaltyNotes.length > 0 ? penaltyRes.round1Order : undefined,
    }
  );
  if (penaltyRes.penaltyNotes.length > 0) {
    next.draftState.round1DraftOrder = penaltyRes.round1Order;
    next.draftState.round1PenaltyNotes = penaltyRes.penaltyNotes;
  }
  next.draftState.candidates = integrateAmateurAndOverseasIntoDraftCandidates(
    next,
    next.draftState.candidates,
    targetDraftClassYear
  );
  injectUndraftedUlsanPlayersIntoDraft(next, next.draftState);
  ensureDraftPickProvenanceInPlace(next);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, upgraded: true };
}

export function scoutDraftCandidate(
  career: CareerSave,
  candidateId: number
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const target = career.draftState.candidates.find((c) => c.id === candidateId);
  if (!target) throw new Error('스카우팅할 드래프트 후보를 찾을 수 없습니다.');
  if (target.scoutAccuracy === '정밀') {
    throw new Error(`${target.name} 선수는 이미 정밀 스카우팅이 완료되었습니다.`);
  }
  const cost = 0.4;
  if (career.finances.cashBalanceBillion !== null && career.finances.cashBalanceBillion < cost) {
    throw new Error(`정밀 스카우팅 비용(${cost}억) 대비 보유 자금이 부족합니다.`);
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const c = next.draftState.candidates.find((x) => x.id === candidateId);
  if (c) {
    c.scoutAccuracy = '정밀';
    c.scoutedAbility = c.ability;
    c.scoutedPotential = c.potential;
  }
  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - cost).toFixed(2));
    next.finances.krwCashPaidBillion = Number((next.finances.krwCashPaidBillion + cost).toFixed(2));
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + cost).toFixed(2));
  } else {
    next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + cost).toFixed(2));
    next.finances.obligations.push({
      id: `ob-scout-draft-${candidateId}-${Date.now()}`,
      label: `드래프트 유망주 정밀 스카우팅 (${c?.name ?? candidateId})`,
      currency: 'KRW',
      amount: cost,
      paidAmount: 0,
    });
  }
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export const MAX_ONE_TIME_SPENDS_PER_SEASON = 3;
export const ONE_TIME_SPEND_COOLDOWN_GAMES = 24;

export function getOneTimeClubSpendStatus(career: CareerSave): {
  canExecute: boolean;
  usedThisSeason: number;
  maxPerSeason: number;
  remainingThisSeason: number;
  cooldownRemainingGames: number;
  blockReason: string | null;
} {
  const f = career.finances;
  const usedThisSeason = f.oneTimeSpendSeason === career.season ? (f.oneTimeSpendSeasonCount ?? 0) : 0;
  const remainingThisSeason = Math.max(0, MAX_ONE_TIME_SPENDS_PER_SEASON - usedThisSeason);
  if (remainingThisSeason <= 0) {
    return {
      canExecute: false,
      usedThisSeason,
      maxPerSeason: MAX_ONE_TIME_SPENDS_PER_SEASON,
      remainingThisSeason: 0,
      cooldownRemainingGames: 0,
      blockReason: `시즌당 구단 자금 집행 한도(${MAX_ONE_TIME_SPENDS_PER_SEASON}회)를 모두 사용했습니다. 다음 시즌에 다시 집행할 수 있습니다.`,
    };
  }

  let cooldownRemainingGames = 0;
  const lastKey = f.oneTimeSpendLastKey;
  if (lastKey) {
    const parts = lastKey.split(':');
    if (parts.length === 3) {
      const lastSeason = Number(parts[0]);
      const lastPhase = parts[1];
      const lastRound = Number(parts[2]);
      if (lastSeason === career.season && Number.isFinite(lastRound)) {
        if (career.phase === 'OFFSEASON' && lastPhase === 'OFFSEASON') {
          return {
            canExecute: false,
            usedThisSeason,
            maxPerSeason: MAX_ONE_TIME_SPENDS_PER_SEASON,
            remainingThisSeason,
            cooldownRemainingGames: 1,
            blockReason: '오프시즌에는 구단 자금 집행을 1회만 실행할 수 있습니다.',
          };
        }
        if (career.phase === lastPhase) {
          const diff = career.gamesPlayed - lastRound;
          if (diff < ONE_TIME_SPEND_COOLDOWN_GAMES) {
            cooldownRemainingGames = Math.max(1, ONE_TIME_SPEND_COOLDOWN_GAMES - diff);
            return {
              canExecute: false,
              usedThisSeason,
              maxPerSeason: MAX_ONE_TIME_SPENDS_PER_SEASON,
              remainingThisSeason,
              cooldownRemainingGames,
              blockReason: `구단 자금 집행 쿨타임이 ${cooldownRemainingGames}경기 남았습니다. (${ONE_TIME_SPEND_COOLDOWN_GAMES}경기 간격)`,
            };
          }
        }
      }
    }
  }

  return {
    canExecute: true,
    usedThisSeason,
    maxPerSeason: MAX_ONE_TIME_SPENDS_PER_SEASON,
    remainingThisSeason,
    cooldownRemainingGames: 0,
    blockReason: null,
  };
}

export function executeOneTimeClubSpend(
  career: CareerSave,
  spendId: OneTimeSpendDef['id']
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (career.finances.cashBalanceBillion === null) {
    throw new Error('먼저 구단 기본 운영자금을 편성하세요.');
  }
  const spendStatus = getOneTimeClubSpendStatus(career);
  if (!spendStatus.canExecute) {
    throw new Error(spendStatus.blockReason ?? '현재 구단 자금 집행을 실행할 수 없습니다.');
  }
  const def = ONE_TIME_SPEND_OPTIONS.find((o) => o.id === spendId);
  if (!def) {
    throw new Error('유효하지 않은 자금 지출 항목입니다.');
  }
  if (career.finances.cashBalanceBillion < def.costBillion) {
    throw new Error(
      `보유 현금(${career.finances.cashBalanceBillion.toFixed(2)}억)이 부족합니다 (필요: ${def.costBillion}억 원).`
    );
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFinanceSubfields(next);
  ensureFranchiseState(next);

  next.finances.cashBalanceBillion = Number(
    ((next.finances.cashBalanceBillion ?? 0) - def.costBillion).toFixed(2)
  );
  next.finances.seasonExpenseBillion = Number(
    (next.finances.seasonExpenseBillion + def.costBillion).toFixed(2)
  );
  next.finances.oneTimeSpendSeason = next.season;
  next.finances.oneTimeSpendSeasonCount = spendStatus.usedThisSeason + 1;
  next.finances.oneTimeSpendLastKey = `${next.season}:${next.phase}:${next.gamesPlayed}`;

  const myTeam = next.playerTeamId;
  const activeRoster = Object.values(next.players).filter(
    (p) =>
      p.teamId === myTeam &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      !isMilitaryServing(p.militaryStatus)
  );

  if (spendId === 'CAMP') {
    for (const p of activeRoster) {
      p.fatigue = Math.max(0, p.fatigue - 8);
      if (p.age <= 25 && p.form < 2) {
        p.form = Math.max(p.form, Math.min(2, p.form + 1));
      }
    }
  } else if (spendId === 'BONUS') {
    next.teams[myTeam].atmosphere = '좋음';
    next.teams[myTeam].popularity = Math.min(100, next.teams[myTeam].popularity + 2);
    for (const p of activeRoster) {
      if (p.rosterTier === '1군') {
        p.morale = '만족';
        p.dissatisfaction = Math.max(0, Math.round((p.dissatisfaction ?? 15) - 6));
        if (p.form < 1) {
          p.form = Math.max(p.form, Math.min(1, p.form + 1));
        }
      }
    }
  } else if (spendId === 'SCOUT') {
    next.teams[myTeam].popularity = Math.min(100, next.teams[myTeam].popularity + 2);
    const unscouted = next.draftState.candidates
      .filter((c) => !c.draftedBy && c.scoutAccuracy !== '정밀')
      .slice(0, 8);
    for (const c of unscouted) {
      c.scoutAccuracy = '정밀';
      c.scoutedAbility = c.ability;
      c.scoutedPotential = c.potential;
    }
  } else if (spendId === 'ANALYTICS') {
    const core3 = activeRoster
      .filter((p) => p.rosterTier === '1군' && p.form < 2)
      .sort((a, b) => b.ability - a.ability)
      .slice(0, 3);
    for (const p of core3) {
      p.form = Math.max(p.form, Math.min(2, p.form + 1));
    }
    for (const p of activeRoster) {
      if (p.category !== '국내') {
        p.kboAdaptation = Math.min(100, (p.kboAdaptation ?? 75) + 6);
      }
    }
  } else if (spendId === 'FAN_FEST') {
    next.teams[myTeam].fanSentiment = Math.min(100, (next.teams[myTeam].fanSentiment ?? 65) + 7);
    next.teams[myTeam].popularity = Math.min(100, next.teams[myTeam].popularity + 3);
  } else if (spendId === 'REHAB_LAB') {
    for (const p of activeRoster) {
      p.fatigue = Math.max(0, p.fatigue - 10);
      if (p.injury) {
        p.injury.daysRemaining = Math.max(1, p.injury.daysRemaining - 2);
      }
    }
  } else if (spendId === 'BATTING_CLINIC') {
    const clinicRng = new SeededRng((next.rngState + next.gamesPlayed * 29 + 101) >>> 0);
    const clinicDate = getCareerCurrentIsoDate(next);
    for (const p of activeRoster) {
      if (p.role === '타자' && p.rosterTier === '1군' && p.form < 1) {
        p.form = Math.max(p.form, Math.min(1, p.form + 1));
      }
    }
    // 유망주 전원 일괄 상승 대신 최대 2명 선별 집중 교정 (장기 전력 인플레 차단)
    const clinicTargets = activeRoster
      .filter((p) => p.role === '타자' && p.age <= 24 && p.ability < p.potential && !p.injury)
      .sort(
        (a, b) =>
          (isBattingFocus(b.trainingFocus) ? 15 : 0) +
          b.potential * 0.7 +
          (b.potential - b.ability) * 0.5 -
          ((isBattingFocus(a.trainingFocus) ? 15 : 0) + a.potential * 0.7 + (a.potential - a.ability) * 0.5)
      )
      .slice(0, 2);
    for (const p of clinicTargets) {
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: next.season,
        date: clinicDate,
        ovrDelta: 1,
        potDelta: 0,
        reason: '구단 타격 클리닉 집중 교정',
        rng: clinicRng,
      });
    }
  } else if (spendId === 'PITCH_LAB') {
    const labRng = new SeededRng((next.rngState + next.gamesPlayed * 31 + 202) >>> 0);
    const labDate = getCareerCurrentIsoDate(next);
    for (const p of activeRoster) {
      if (p.role === '투수' && p.rosterTier === '1군') {
        p.fatigue = Math.max(0, p.fatigue - 6);
        if (p.form < 1) {
          p.form = Math.max(p.form, Math.min(1, p.form + 1));
        }
      }
    }
    // 유망주 전원 일괄 상승 대신 최대 2명 선별 집중 보강 (장기 전력 인플레 차단)
    const pitchTargets = activeRoster
      .filter((p) => p.role === '투수' && p.age <= 24 && p.ability < p.potential && !p.injury)
      .sort(
        (a, b) =>
          (isStuffFocus(b.trainingFocus) || b.trainingFocus === '제구' ? 12 : 0) +
          b.potential * 0.7 +
          (b.potential - b.ability) * 0.5 -
          ((isStuffFocus(a.trainingFocus) || a.trainingFocus === '제구' ? 12 : 0) + a.potential * 0.7 + (a.potential - a.ability) * 0.5)
      )
      .slice(0, 2);
    for (const p of pitchTargets) {
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: next.season,
        date: labDate,
        ovrDelta: 1,
        potDelta: 0,
        reason: '구단 피칭 디자인 집중 특강',
        rng: labRng,
      });
    }
  } else if (spendId === 'BRAND_CAMPAIGN') {
    next.teams[myTeam].popularity = Math.min(100, next.teams[myTeam].popularity + 3);
    next.teams[myTeam].fanSentiment = Math.min(100, (next.teams[myTeam].fanSentiment ?? 65) + 5);
    if (next.ownerEval) {
      next.ownerEval.ownerTrust = Math.min(100, next.ownerEval.ownerTrust + 2);
    }
  }

  // #1: 사용한 일회성 프로그램을 즉시 다른 프로그램으로 교체!
  const currentActive =
    next.finances.activeSpendOfferIds && next.finances.activeSpendOfferIds.length === 3
      ? [...next.finances.activeSpendOfferIds]
      : [...DEFAULT_ACTIVE_SPEND_IDS];
  const used = new Set(next.finances.usedSpendOfferIds ?? []);
  used.add(spendId);

  const allIds = ONE_TIME_SPEND_OPTIONS.map((o) => o.id);
  let replacement = allIds.find((id) => !currentActive.includes(id) && !used.has(id));
  if (!replacement) {
    // Cycle pool cleanly if all 9 have been used
    used.clear();
    used.add(spendId);
    replacement = allIds.find((id) => !currentActive.includes(id)) ?? allIds[0];
  }
  const slotIdx = currentActive.indexOf(spendId);
  if (slotIdx >= 0 && replacement) {
    currentActive[slotIdx] = replacement;
  }
  next.finances.activeSpendOfferIds = currentActive;
  next.finances.usedSpendOfferIds = [...used];

  const repDef = ONE_TIME_SPEND_OPTIONS.find((o) => o.id === replacement);
  next.transactionLogs.unshift({
    id: `tx-spend-${spendId}-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '재정',
    teamId: myTeam,
    summary: `구단 자금 집행: ${def.name} (-${def.costBillion}억 원)`,
    detail: `${def.effectSummary}${repDef ? ` · 신규 프로그램 [${repDef.name}] 교체 편성` : ''}`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function payUnpaidObligation(
  career: CareerSave,
  obligationId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const ob = next.finances.obligations.find((o) => o.id === obligationId);
  if (!ob) throw new Error('지급할 의무 항목을 찾을 수 없습니다.');
  const remaining = Math.max(0, ob.amount - ob.paidAmount);
  if (remaining <= 0) throw new Error('이미 완납된 항목입니다.');

  const krwCostBillion =
    ob.currency === 'KRW'
      ? remaining
      : Number(((remaining * 1350) / 100_000_000).toFixed(2));

  if (next.finances.cashBalanceBillion === null && !next.isPreservedMaster) {
    throw new Error('먼저 구단 기본 운영자금을 편성하세요.');
  }

  if (next.finances.cashBalanceBillion !== null) {
    if (next.finances.cashBalanceBillion < krwCostBillion) {
      throw new Error(
        `보유 현금(${next.finances.cashBalanceBillion.toFixed(2)}억)이 부족합니다 (필요: ${krwCostBillion.toFixed(2)}억 원).`
      );
    }
    next.finances.cashBalanceBillion = Number(
      (next.finances.cashBalanceBillion - krwCostBillion).toFixed(2)
    );
  }

  ob.paidAmount = ob.amount;
  if (ob.currency === 'KRW') {
    next.finances.krwUnpaidBillion = Math.max(0, Number((next.finances.krwUnpaidBillion - remaining).toFixed(2)));
    next.finances.krwCashPaidBillion = Number((next.finances.krwCashPaidBillion + remaining).toFixed(2));
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + remaining).toFixed(2));
  } else {
    next.finances.usdUnpaid = Math.max(0, next.finances.usdUnpaid - remaining);
    next.finances.usdCashPaid += remaining;
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + krwCostBillion).toFixed(2));
  }

  next.transactionLogs.unshift({
    id: `tx-pay-${Date.now()}`,
    date: getCareerCurrentIsoDate(next),
    type: '재정',
    teamId: next.playerTeamId,
    summary: `현금 지급 실행: ${ob.label} (${ob.currency === 'KRW' ? `${remaining.toFixed(2)}억 원` : `$${remaining.toLocaleString()} / 환산 ${krwCostBillion.toFixed(2)}억`})`,
  });

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function computeSeasonAwards(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (career.gamesPlayed < career.totalRegularGames) {
    throw new Error(`정규시즌 ${career.totalRegularGames}경기 종료 후에만 공식 시상식을 진행할 수 있습니다.`);
  }
  if (career.phase !== 'OFFSEASON') {
    throw new Error('포스트시즌(한국시리즈) 종료 후 오프시즌에만 공식 시상식을 진행할 수 있습니다.');
  }

  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  const alreadyCreditedThisSeason = next.lastServiceCreditedSeason === next.season;
  const { awards: awardSeason, alreadyComputed } = runOfficialSeasonAwardsCeremonyInPlace(next, {
    setPendingCeremony: false,
  });

  ensureFranchiseState(next);
  if (!alreadyComputed) {
    archiveCompletedSeasonRecords(next, awardSeason);
    if (awardSeason.mvp && awardSeason.mvp.teamId === next.playerTeamId) {
      unlockTrophy(next, {
        title: `${next.season} 정규시즌 MVP 배출`,
        category: '개인배출',
        description: `${awardSeason.mvp.playerName} (${awardSeason.mvp.statSummary})`,
        earnedDate: `${next.season}-11-15`,
      });
    }
    if (
      awardSeason.managerOfTheYear &&
      awardSeason.managerOfTheYear.teamId === next.playerTeamId
    ) {
      unlockTrophy(next, {
        title: `${next.season} 올해의 감독상 수상`,
        category: '개인배출',
        description: `${awardSeason.managerOfTheYear.managerName} 감독 (${awardSeason.managerOfTheYear.wins}승 ${awardSeason.managerOfTheYear.losses}패 · ${awardSeason.managerOfTheYear.rank}위)`,
        earnedDate: `${next.season}-11-15`,
      });
    }
  }
  // #1.5: 144경기 정규시즌 완주 선수 연차·등록일수(145일/시즌) 1회 확정 반영 (포스팅 7시즌·FA 8시즌 자격 정합화)
  finalizeCompletedSeasonRegistrationInPlace(next);
  // #2: 시즌 종료 후 자격 갖춘 소속 스타 선수들의 MLB 포스팅 직접 신청 요구 생성 + AI 구단 오프시즌 MLB 포스팅 처리
  generateEndOfSeasonPostingRequests(next);
  const postseasonPostingRng = new SeededRng((next.rngState + next.season * 7919) >>> 0);
  processOffseasonOtherClubMlbPostings(next, postseasonPostingRng, {
    seasonKey: next.season,
    postingDate: `${next.season}-11-15`,
  });
  // #3: 시즌 종료 후 전체 10개 구단 공식 경쟁균형세(샐러리캡·2027+하한액) 최종 정산 (1회 차감 보장)
  settleSeasonCompetitiveBalance(next, next.season, `${next.season}-11-16`);
  // #4: 시즌 종료·FA 공시 시점에 FA 자격을 취득한 만료 선수는 소속 구단에서 자동 이탈
  // 기존 세이브에 직전 오프시즌 롤오버로 잘못 잔류한 당해 faReleasedSeason이 있고 아직 당해 정산 전이었다면 정화 후 정상 공시
  if (
    !alreadyCreditedThisSeason &&
    next.faReleasedSeason === next.season &&
    next.gamesPlayed >= next.totalRegularGames &&
    next.offseasonRolledOverSeason !== next.season
  ) {
    next.faReleasedSeason = undefined;
  }
  releaseExpiredFaPlayersToMarket(next, `${next.season}-11-16`);
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 시즌 종료 후 다음 시즌(YYYY+1)으로 먼저 연도를 넘긴 뒤, 해당 시즌의 오프시즌 단장실로 진입합니다.
 * - 기존 세이브/시상식 확인 완료 직후 호출하여 연도·나이·은퇴·군복무 전역·계약 만료·FA 시장을 새 시즌 기준으로 먼저 반영합니다.
 */
export function enterNextSeasonOffseason(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season) {
    return { nextCareer: career, backupSnapshot: career };
  }
  return advanceToNextSeason(career, { enterOffseasonFirst: true });
}

/**
 * 이미 다음 시즌(YYYY)으로 연도 전환을 마친 오프시즌 단장실에서 모든 필수 업무를 완료한 뒤,
 * 연도 중복 증가 없이 해당 시즌의 정규리그(YYYY-03-28)를 개막합니다.
 */
function buildExtraRetiredUniformMap(career: CareerSave): Partial<Record<TeamId, number[]>> {
  const map: Partial<Record<TeamId, number[]>> = {};
  for (const r of career.leagueHistory?.retiredNumbers ?? []) {
    if (!map[r.teamId]) map[r.teamId] = [];
    if (!map[r.teamId]!.includes(r.number)) map[r.teamId]!.push(r.number);
  }
  for (const c of career.retirementCeremonies ?? []) {
    if (c.numberRetired && typeof c.uniformNumber === 'number') {
      if (!map[c.teamId]) map[c.teamId] = [];
      if (!map[c.teamId]!.includes(c.uniformNumber)) map[c.teamId]!.push(c.uniformNumber);
    }
  }
  return map;
}

export function openRolledOverRegularSeason(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);
  const seasonNum = next.season;
  const rng = new SeededRng((next.rngState + seasonNum * 197) >>> 0);

  // 0) 재계약을 결정하지 않은 우리 구단 코치는 1년 자동 연장
  extendUnresolvedCoachContractsInPlace(next);

  // 1) 미계약 잔여 FA 및 해외 복귀 선수 최종 정리 (AI 구단 + 원클럽맨 레전드 원소속 잔류)
  resolveRemainingAiFaCompetitionInPlace(next, `${seasonNum}-03-10`);
  processExpiredFaCompensationDeadlinesInPlace(next, `${seasonNum}-03-12`, true);
  runAiClubsOverseasReturneeMarketInPlace(next, {
    dateStr: `${seasonNum}-03-10`,
    maxSignings: 3,
    roundSeed: seasonNum,
    forceSign: true,
  });
  // 오프시즌 포스팅·해외 FA 진출 선수가 해외파 추적 명단 및 MLB 진출 현황에 누락 없이 반영되도록 개막 직전 동기화
  ensureAmateurAndOverseasStateInPlace(next);
  syncMlbExportsWithOverseasInPlace(next, `${seasonNum}-03-15`);

  // 2) AI 구단 새 시즌 개막 외국인(3명)·아시아쿼터(1명) 평가·교체 및 정원 정합성 보정
  processAiClubsOffseasonForeignDecisionsInPlace(next, rng, {
    nextSeasonNum: seasonNum,
    dateStr: `${seasonNum}-03-12`,
  });
  reconcileAiForeignSlotsInPlace(next, rng, seasonNum, `${seasonNum}-03-15`);

  // 3) 잔여 미계약 FA 선수(원클럽맨 레전드는 원소속팀 잔류) 및 만료 국내 선수 개막 전 계약 확정
  const minSal = getKboMinSalaryBillion(seasonNum);
  for (const p of Object.values(next.players)) {
    if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') {
      continue;
    }
    if (p.rosterTier === 'FA') {
      if (p.category !== '국내') {
        p.rosterTier = '제외후보';
        detachDepartedPlayerFromClubInPlace(next, p, p.teamId);
        continue;
      }
      // 웨이버 미영입 당해시즌 계약금지 대상은 개막 잔여 FA 자동 계약에서 제외
      const isWaiverBannedThisSeason = (next.unclaimedFreeAgents ?? []).some(
        (u) =>
          u.player.id === p.id &&
          (u.status === '당해시즌계약금지' || seasonNum < u.eligibleSeason)
      );
      if (isWaiverBannedThisSeason) {
        continue;
      }
      if ((p.ability <= 55 && p.age >= 36) || (p.ability <= 48 && p.age >= 35) || p.age >= 43) {
        p.rosterTier = '은퇴';
        detachDepartedPlayerFromClubInPlace(next, p, p.teamId);
        assignRetiredPlayerCareerInPlace(next, p, rng);
        continue;
      }
      const originTeam = p.formerTeamId ?? p.teamId;
      // 방출 후 새 팀을 못 찾은 선수 일부는 울산 웨일즈에서 재기 도전 (시즌 최대 4명)
      if (
        isReleasedPlayerBoundForUlsan(next, p) &&
        tryJoinReleasedPlayerToUlsanInPlace(next, p, originTeam)
      ) {
        detachDepartedPlayerFromClubInPlace(next, p, p.teamId);
        continue;
      }
      const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(next, p, originTeam);
      const aiCandidates = getActiveTeamIds(next).filter((t) => t !== next.playerTeamId);
      // 사용자 구단이 재계약하지 않은 선수는 단장 승인 없이 되돌아오지 않고 타 구단과 계약
      const destTeam = lifetimeRetention.isLifetimeAnchor && originTeam !== next.playerTeamId
        ? originTeam
        : aiCandidates
            .map((tid) => {
              const cap = computeSalaryCapSummary(next, tid);
              // 캡 여유가 가장 큰 한 구단이 잔여 선수를 모두 떠안지 않도록 정원 포화 구단은 감점 (시즌 전환 advanceToNextSeason과 동일 기준)
              const clubCount = Object.values(next.players).filter(
                (pl) =>
                  pl.teamId === tid &&
                  (pl.rosterTier === '1군' || pl.rosterTier === '2군' || pl.rosterTier === '육성')
              ).length;
              const saturationPenalty =
                clubCount >= 68 ? 50 + (clubCount - 68) * 12 : clubCount >= 65 ? 18 : 0;
              return {
                tid,
                score:
                  cap.capBillion - cap.teamTop40PayrollBillion + (tid === originTeam ? 16 : 0) - saturationPenalty,
              };
            })
            .sort((a, b) => b.score - a.score)[0]?.tid ?? originTeam;
      const stayedOriginal = destTeam === originTeam;
      p.teamId = destTeam;
      p.formerTeamId = undefined;
      p.clubTenureSeasons = stayedOriginal ? getPlayerClubTenureSeasons(p) + 1 : 1;
      appendPlayerTeamHistoryInPlace(
        p,
        destTeam,
        seasonNum,
        stayedOriginal ? 'FA 잔류' : 'FA 이적',
        {
          transferDate: `${seasonNum}-03-15`,
          moveType: stayedOriginal ? 'FA 잔류' : 'FA 이적',
          fromTeamId: originTeam,
        }
      );
      markReleasedPlayerSignedInPlace(next, p.id, destTeam, `${KBO_TEAMS[destTeam].name} FA 계약`);
      const wasReleasedFa = Boolean(p.releasedAfter2026);
      p.releasedAfter2026 = undefined;
      p.releaseDate = undefined;
      p.releaseNote = undefined;
      if (Array.isArray(next.unclaimedFreeAgents)) {
        const ufa = next.unclaimedFreeAgents.find((u) => u.player.id === p.id && u.status !== '재계약완료');
        if (ufa) {
          ufa.status = '재계약완료';
          ufa.signedTeamId = destTeam;
          ufa.statusUpdatedDate = `${seasonNum}-03-15`;
        }
      }
      if (!wasReleasedFa) {
        p.faQualificationCount = getPriorFaQualificationCount(p, seasonNum) + 1;
      }
      const openLimits = getKboFirstTeamRosterLimits(next);
      const dest1st = Object.values(next.players).filter(
        (pl) => pl.teamId === destTeam && pl.rosterTier === '1군' && pl.id !== p.id
      );
      const can1st = p.ability >= 70 && dest1st.length < openLimits.maxRegistered;
      p.rosterTier = can1st ? '1군' : '2군';
      p.gameDayActive =
        can1st && !p.injury && dest1st.filter((pl) => pl.gameDayActive).length < openLimits.maxGameDayActive;
      p.signedAsFaSeason = seasonNum;
      const years = wasReleasedFa
        ? 1
        : p.age >= 37
          ? 1
          : p.age >= 35
            ? p.ability >= 78
              ? 2
              : 1
            : Math.min(3, getMaxRealisticFaYears(p.age, p.ability));
      const annual = wasReleasedFa
        ? Number(Math.max(minSal, Math.min(0.8, (p.ability - 58) * 0.05 + minSal)).toFixed(2))
        : Number(Math.max(1.5, (p.ability - 66) * 0.65).toFixed(1));
      const signingBonus = wasReleasedFa ? 0 : Number((annual * 0.8).toFixed(1));
      p.contract = {
        status: '확정',
        currency: 'KRW',
        years,
        yearsRemaining: years,
        annualSalary: annual,
        signingBonus,
        totalValue: Number((annual * years + signingBonus).toFixed(1)),
        startSeason: seasonNum,
        endSeason: seasonNum + years - 1,
        isFAEligible: false,
        faGrade: null,
        optionBonusPaidBillion: 0,
        note: `${seasonNum} FA 계약 (${KBO_TEAMS[destTeam].shortName})`,
      };
      if (signingBonus > 0) {
        if (destTeam === next.playerTeamId) {
          if (next.finances.cashBalanceBillion !== null) {
            next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - signingBonus).toFixed(2));
            next.finances.krwCashPaidBillion = Number((next.finances.krwCashPaidBillion + signingBonus).toFixed(2));
            next.finances.signingBonusPaidBillion = Number(
              ((next.finances.signingBonusPaidBillion ?? 0) + signingBonus).toFixed(2)
            );
            next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + signingBonus).toFixed(2));
            if (next.finances.cashBalanceBillion < 0) {
              next.finances.cumulativeDeficitBillion = Number(
                Math.abs(next.finances.cashBalanceBillion).toFixed(2)
              );
              next.finances.spendingFrozenReason = `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
            }
          } else {
            next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + signingBonus).toFixed(2));
            next.finances.obligations.push({
              id: `ob-contract-bonus-fa-open-${p.id}-${seasonNum}`,
              label: `${p.name} 원클럽맨 FA 잔류 계약금`,
              currency: 'KRW',
              amount: signingBonus,
              paidAmount: 0,
            });
          }
        } else {
          adjustAiClubFinancesInPlace(next, destTeam, -signingBonus);
        }
      }
      reassignNonConflictingUniformNumber(next, p, destTeam);
      if (p.rosterTier === '1군') {
        if (p.role === '투수' && !next.teams[destTeam].rotationOrder.includes(p.id) && !next.teams[destTeam].bullpenOrder.includes(p.id)) {
          next.teams[destTeam].bullpenOrder.push(p.id);
        } else if (p.role === '타자' && !next.teams[destTeam].lineupOrder.includes(p.id) && !next.teams[destTeam].benchOrder.includes(p.id)) {
          next.teams[destTeam].benchOrder.push(p.id);
        }
      }
      continue;
    }

    // 개막 시점에 발효 도래한 예약 비FA 다년계약(pendingExtension) 우선 활성화
    const openPendingExt = p.contract.pendingExtension;
    if (
      p.category === '국내' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성') &&
      openPendingExt &&
      openPendingExt.startSeason <= seasonNum
    ) {
      if (p.contract.currency === 'KRW' && (p.contract.annualSalary ?? 0) > 0) {
        p.previousAnnualSalary = p.contract.annualSalary;
      }
      const extEnd = Math.max(
        openPendingExt.endSeason,
        openPendingExt.startSeason + Math.max(1, openPendingExt.years) - 1
      );
      p.contract = {
        ...p.contract,
        status: '확정',
        currency: 'KRW',
        years: openPendingExt.years,
        yearsRemaining: Math.max(1, extEnd - seasonNum + 1),
        annualSalary: openPendingExt.annualSalary,
        annualSalariesByYear: openPendingExt.annualSalariesByYear,
        signingBonus: openPendingExt.signingBonus ?? 0,
        totalValue: openPendingExt.totalValue,
        startSeason: openPendingExt.startSeason,
        endSeason: extEnd,
        isFAEligible: false,
        faGrade: null,
        optionType: openPendingExt.optionType ?? '없음',
        optionYearSalary: openPendingExt.optionYearSalary,
        optionBuyoutBillion: openPendingExt.optionBuyoutBillion,
        incentiveTarget: openPendingExt.incentiveTarget,
        incentiveConditionCode: openPendingExt.incentiveConditionCode,
        incentiveTotalBillion: openPendingExt.incentiveTotalBillion,
        incentiveBonusBillion: openPendingExt.incentiveBonusBillion,
        incentivePaid: false,
        optionBonusPaidBillion: 0,
        note: openPendingExt.note,
        pendingExtension: undefined,
      };
      p.salaryNegotiationStatus = '협상완료';
      p.demandedSalaryBillion = undefined;
      continue;
    }

    // 개막 시점까지 만료 상태인 국내 선수 자동 1년 갱신 (연봉 조정 합의 처리)
    if (
      p.category === '국내' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성') &&
      (p.contract.status === '만료' || p.contract.yearsRemaining <= 0)
    ) {
      const sal = Number(Math.max(minSal, p.contract.annualSalary || minSal).toFixed(2));
      p.contract.status = '확정';
      p.contract.years = 1;
      p.contract.yearsRemaining = 1;
      p.contract.annualSalary = sal;
      p.contract.signingBonus = 0;
      p.contract.totalValue = sal;
      p.contract.startSeason = seasonNum;
      p.contract.endSeason = seasonNum;
      p.contract.optionType = '없음';
      p.contract.optionYearSalary = undefined;
      p.contract.incentiveTarget = undefined;
      p.contract.incentiveTotalBillion = undefined;
      p.contract.incentiveBonusBillion = undefined;
      p.contract.incentivePaid = false;
      p.contract.optionBonusPaidBillion = 0;
      p.salaryNegotiationStatus = '협상완료';
    } else if (
      (p.category === '외국인' || p.category === '아시아쿼터') &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      (p.contract.status === '만료' || p.contract.yearsRemaining <= 0)
    ) {
      // 오프시즌 중 미갱신 상태로 개막을 맞은 보유 외국인·아시아쿼터 선수 자동 1년 보류 재계약
      const fallbackUsd = p.category === '아시아쿼터' ? 150_000 : 800_000;
      const salUsd = Math.max(100_000, Math.round(p.contract.annualSalary || p.contract.totalValue || fallbackUsd));
      p.contract.status = '확정';
      p.contract.currency = 'USD';
      p.contract.years = 1;
      p.contract.yearsRemaining = 1;
      p.contract.annualSalary = salUsd;
      p.contract.signingBonus = 0;
      p.contract.totalValue = salUsd;
      p.contract.startSeason = seasonNum;
      p.contract.endSeason = seasonNum;
      p.contract.note = `${seasonNum} ${p.category} 개막 자동 재계약 ($${salUsd.toLocaleString()})`;
      p.salaryNegotiationStatus = '협상완료';
    }
  }

  // 4) 구단주 평가 목표를 새 시즌(YYYY) 기준으로 초기화 (신뢰도 보존)
  const prevTrust = next.ownerEval?.ownerTrust ?? 68;
  next.ownerEval = buildInitialOwnerEval(next.playerTeamId, seasonNum);
  next.ownerEval.ownerTrust = Math.max(40, Math.min(95, prevTrust));

  // 5) 전 구단 타순·불펜·등번호 및 AI 1군 등록 30인/정식등록 68인 정원 최종 정비 후 정규시즌 개막 전환
  for (const tid of getActiveTeamIds(next)) {
    if (tid !== next.playerTeamId) {
      const t = next.teams[tid];
      const openingCap = KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT;
      const getAiFirst = () =>
        Object.values(next.players).filter(
          (p) =>
            p.teamId === tid &&
            p.rosterTier === '1군' &&
            !isMilitaryServing(p.militaryStatus)
        );
      let trimGuard = 0;
      while (trimGuard < 24) {
        trimGuard++;
        const act = getAiFirst();
        if (act.length <= openingCap) break;
        const actBat = act.filter((p) => p.role === '타자');
        const actPit = act.filter((p) => p.role === '투수');
        const preferPitcher = actPit.length > 15 || (actBat.length <= 14 && actPit.length > 11);
        const protectedIds = new Set<string>([...t.lineupOrder, ...t.rotationOrder]);
        const firstCatchers = actBat
          .filter((p) => p.position === 'C')
          .sort((a, b) => b.ability - a.ability);
        for (const fc of firstCatchers.slice(0, 2)) protectedIds.add(fc.id);
        const pickDemote = (pool: Player[]) =>
          pool
            .filter(
              (p) =>
                !protectedIds.has(p.id) &&
                p.pitchRole !== '마무리' &&
                p.pitchRole !== '셋업맨'
            )
            .sort((a, b) => {
              const forPenA = a.category !== '국내' ? 20 : 0;
              const forPenB = b.category !== '국내' ? 20 : 0;
              return a.ability + forPenA - (b.ability + forPenB);
            })[0];
        const demote =
          (preferPitcher ? pickDemote(actPit) : pickDemote(actBat)) ??
          (preferPitcher ? pickDemote(actBat) : pickDemote(actPit));
        if (!demote) break;
        demote.rosterTier = '2군';
        demote.gameDayActive = false;
        t.benchOrder = t.benchOrder.filter((id) => id !== demote.id);
        t.bullpenOrder = t.bullpenOrder.filter((id) => id !== demote.id);
      }
      const officialClubPlayers = Object.values(next.players).filter(
        (p) =>
          p.teamId === tid &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus)
      );
      if (officialClubPlayers.length > 68) {
        const overflow = officialClubPlayers.length - 68;
        const devDemotePool = officialClubPlayers
          .filter(
            (p) =>
              p.rosterTier === '2군' &&
              p.category === '국내' &&
              !isMilitaryServing(p.militaryStatus)
          )
          .sort((a, b) => a.ability - b.ability || a.potential - b.potential);
        for (let i = 0; i < Math.min(overflow, devDemotePool.length); i++) {
          devDemotePool[i].rosterTier = '육성';
          devDemotePool[i].gameDayActive = false;
          reassignNonConflictingUniformNumber(next, devDemotePool[i], tid);
        }
      }
    }
    // 개막 정리 중 다른 구단으로 옮긴 선수가 이전 구단 벤치·불펜 명단에 남지 않도록 정리
    const openingTeam = next.teams[tid];
    if (openingTeam) {
      const isOwnFirst = (id: string) =>
        next.players[id]?.teamId === tid && next.players[id]?.rosterTier === '1군';
      openingTeam.benchOrder = openingTeam.benchOrder.filter(isOwnFirst);
      openingTeam.bullpenOrder = openingTeam.bullpenOrder.filter(isOwnFirst);
    }
    assignTeamBullpenRolesInPlace(next, tid, { forceReassign: false });
    reconcileTeamLineupPositionsInPlace(next, tid);
    if (next.teams[tid]) next.teams[tid].nextStarterIdx = 0;
    normalizeGameDayActiveInPlace(next, tid, { fill: tid !== next.playerTeamId });
  }
  deduplicateAllTeamsUniformNumbersInPlace(next.players, buildExtraRetiredUniformMap(next));
  ensureCareerOotpRatingsInPlace(next);

  next.phase = 'REGULAR_SEASON';
  next.currentDate = `${seasonNum}-03-28`;
  syncAllAgesToDateInPlace(next, next.currentDate);
  next.gamesPlayed = 0;
  next.currentSeriesIndex = 0;
  next.offseasonRolledOverSeason = undefined;
  next.faReleasedSeason = undefined;
  next.lastCompletedSeasonSettlement = undefined;
  next.offseasonStep = undefined;
  next.offseasonStep8 = undefined;
  next.completedOffseasonSteps8 = [];
  next.faCompetition = undefined;
  next.pendingAwardsCeremonySeason = null;

  pushNews(next, {
    date: `${seasonNum}-03-28`,
    category: '경기·시리즈',
    headline: `[${seasonNum} KBO 정규시즌 개막] 단장 최종 개막 승인 · ${next.totalRegularGames}경기 대장정 돌입!`,
    body: `${seasonNum}시즌 오프시즌 준비를 마치고 정규리그가 개막합니다. ${KBO_TEAMS[next.playerTeamId].name} 시즌 목표: ${next.ownerEval.targetRankLabel}`,
    teamId: next.playerTeamId,
    isHighlight: true,
  });

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

/**
 * 단장 최종 승인 기반 오프시즌 완료 → 차기 시즌 개막 실행
 * - KBO 시상식 미확인 또는 오프시즌 필수 업무(1·2·3·5·7단계) 미완료 시 차기 시즌 개막 엄격 차단
 * - 이미 다음 시즌으로 연도 전환을 마친 뒤 오프시즌을 진행한 경우(offseasonRolledOverSeason === career.season)에는
 *   연도 중복 증가 없이 해당 시즌의 정규리그를 개막합니다.
 */
export function approveAndStartNextSeasonFromOffseason(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (career.phase !== 'OFFSEASON') {
    throw new Error('오프시즌 단계에서만 차기 시즌 개막을 승인할 수 있습니다.');
  }
  const readiness = getOffseason8StepReadiness(career);
  if (!readiness.canApproveNextSeason) {
    throw new Error(
      `오프시즌 필수 업무를 모두 완료해야 다음 시즌을 개막할 수 있습니다: ${readiness.blockingReasons[0] ?? '미완료 필수 항목 존재'}`
    );
  }
  if (career.offseasonRolledOverSeason === career.season) {
    return openRolledOverRegularSeason(career);
  }
  return advanceToNextSeason(career);
}

/**
 * Advances career to next season: increments Korean age +1 for every player (v4.60.8/v4.58),
 * applies realistic offseason aging/retirements, Sangmu discharges, HOF inductions,
 * sets next-season draft order strictly in REVERSE of previous season standings (#36),
 * and prepares the new 144-game regular season while preserving championHistory & awardsHistory.
 */
export function advanceToNextSeason(
  career: CareerSave,
  options?: { enterOffseasonFirst?: boolean }
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  const enterOffseasonFirst = Boolean(options?.enterOffseasonFirst);
  const backupSnapshot = cloneCareer(career);
  const next = cloneCareer(career);
  ensureFranchiseState(next);
  const rng = new SeededRng(next.rngState + next.season * 31);

  // 연도 전환 직전 완료된 시즌 결산 스냅샷을 보존 (오프시즌 단장실 1단계 표시용)
  const preRolloverStandings = computeStandings(next.gamesLedger, getActiveTeamIds(next));
  const myPreStanding = preRolloverStandings.find((s) => s.teamId === next.playerTeamId);
  const preTopBatters = Object.values(next.players)
    .map((p) => ({ p, bs: p.teamId === next.playerTeamId ? getPlayerSeasonBatterStats(p) : null }))
    .filter((entry): entry is { p: Player; bs: BatterStats } => Boolean(entry.bs && (entry.bs.PA ?? 0) > 0))
    .sort((a, b) => (b.bs.HR ?? 0) * 3 + (b.bs.H ?? 0) - ((a.bs.HR ?? 0) * 3 + (a.bs.H ?? 0)))
    .slice(0, 3)
    .map(({ p: b, bs }) => {
      const avg = calcAVG(bs.H, bs.AB);
      return {
        playerId: b.id,
        name: b.name,
        position: b.role === '타자' ? b.position : (b.twoWaySecondaryPosition ?? 'DH'),
        nationality: b.nationality,
        avg: avg !== null ? avg.toFixed(3) : '-',
        hr: bs.HR ?? 0,
        rbi: bs.RBI ?? 0,
      };
    });
  const preTopPitchers = Object.values(next.players)
    .map((p) => ({ p, ps: p.teamId === next.playerTeamId ? getPlayerSeasonPitcherStats(p) : null }))
    .filter((entry): entry is { p: Player; ps: PitcherStats } => Boolean(entry.ps && (entry.ps.outs ?? 0) > 0))
    .sort(
      (a, b) =>
        (b.ps.W ?? 0) * 4 + (b.ps.SV ?? 0) * 3 + (b.ps.outs ?? 0) / 30 -
        ((a.ps.W ?? 0) * 4 + (a.ps.SV ?? 0) * 3 + (a.ps.outs ?? 0) / 30)
    )
    .slice(0, 3)
    .map(({ p: pt, ps }) => {
      const era = calcERA(ps.ER, ps.outs);
      return {
        playerId: pt.id,
        name: pt.name,
        position: pt.role === '투수' ? pt.position : (pt.twoWaySecondaryPosition ?? 'SP'),
        nationality: pt.nationality,
        era: era !== null ? era.toFixed(2) : '-',
        w: ps.W ?? 0,
        l: ps.L ?? 0,
        sv: ps.SV ?? 0,
        ip: formatIP(ps.outs ?? 0),
      };
    });
  const preservedSettlement = enterOffseasonFirst
    ? {
        season: next.season,
        myRank: myPreStanding?.rank ?? null,
        myWins: myPreStanding?.wins ?? 0,
        myLosses: myPreStanding?.losses ?? 0,
        myDraws: myPreStanding?.draws ?? 0,
        championTeamId: next.postseason?.champion ?? null,
        seasonRevenueBillion: Number((next.finances.seasonRevenueBillion ?? 0).toFixed(1)),
        seasonExpenseBillion: Number((next.finances.seasonExpenseBillion ?? 0).toFixed(1)),
        topBatters: preTopBatters,
        topPitchers: preTopPitchers,
      }
    : undefined;
  const preservedOwnerEvalForOffseason = enterOffseasonFirst && next.ownerEval
    ? structuredClone(next.ownerEval)
    : null;

  // 시즌 결산 보고서 보존 (경기 기록·재정이 초기화되기 전의 실제 결과)
  archiveSeasonReportInPlace(next);

  const activeTeams = getActiveTeamIds(next);
  // #36: Compute reverse draft order from finished season final standings (incl. Korean Series) BEFORE clearing gamesLedger
  const reverseOrder =
    next.postseason?.champion
      ? computeReverseDraftOrder(next)
      : next.nextSeasonDraftOrder && next.nextSeasonDraftOrder.length === activeTeams.length
        ? [...next.nextSeasonDraftOrder]
        : computeReverseDraftOrder(next);

  // #12: Archive completed season summary BEFORE wiping gamesLedger if not yet archived
  if (next.gamesLedger.length > 0 && !(next.seasonHistory ?? []).some((s) => s.season === next.season)) {
    const curAwards = next.awardsHistory.find((a) => a.season === next.season) ?? null;
    archiveCompletedSeasonRecords(next, curAwards);
  }

  // #3: End-of-season automatic firing for bottom-2 underperforming other clubs if not already replaced
  const finishedStandings = computeStandings(next.gamesLedger, activeTeams);
  if (finishedStandings.length === activeTeams.length) {
    for (const row of finishedStandings.slice(-2)) {
      if (
        row.teamId !== next.playerTeamId &&
        !(next.firedManagerTeamsThisSeason ?? []).includes(row.teamId) &&
        !isManagerInHoneymoonSeason(next, row.teamId) &&
        row.pct < 0.42
      ) {
        fireAndReplaceClubManager(
          next,
          row.teamId,
          `${next.season}시즌 최종 ${row.rank}위 부진 책임 경질`,
          `${next.season}-11-05`,
          row.rank,
          row.pct,
          true
        );
      }
    }
  }

  // 시즌 종료 경쟁균형세 최종 정산 및 연차·등록일수 1회 확정 반영 (중복 실행 방지)
  const finishedSeasonNum = next.season;
  finalizeCompletedSeasonRegistrationInPlace(next);
  settleSeasonCompetitiveBalance(next, finishedSeasonNum, `${finishedSeasonNum}-11-16`);
  if (enterOffseasonFirst) {
    // 다음 시즌으로 넘어가기 직전(finishedSeasonNum 기준)에 계약이 만료된 FA 자격 선수만 1회 정확히 공시
    // 기존 세이브에 잘못 잔류한 당해 faReleasedSeason(이전 롤오버 유산)이 남아 있고 아직 해당 시즌 FA를 안 풀었다면 자동 정화
    if (
      next.faReleasedSeason === finishedSeasonNum &&
      next.gamesPlayed >= next.totalRegularGames &&
      next.offseasonRolledOverSeason !== finishedSeasonNum
    ) {
      const anyFreshFaFromFinished = Object.values(next.players).some(
        (p) => p.rosterTier === 'FA' && p.contract.endSeason === finishedSeasonNum
      );
      if (!anyFreshFaFromFinished) {
        next.faReleasedSeason = undefined;
      }
    }
    if (next.faReleasedSeason !== finishedSeasonNum) {
      releaseExpiredFaPlayersToMarket(next, `${finishedSeasonNum}-11-16`);
    }
  } else {
    // 미계약 잔여 FA 및 해외 복귀 선수들에 대한 AI 구단 오프시즌 최종 정리 (사용자 구단 자동 체결 없음)
    resolveRemainingAiFaCompetitionInPlace(next, `${finishedSeasonNum}-12-10`);
    processExpiredFaCompensationDeadlinesInPlace(next, `${finishedSeasonNum}-12-12`, true);
    runAiClubsOverseasReturneeMarketInPlace(next, {
      dateStr: `${finishedSeasonNum}-12-10`,
      maxSignings: 3,
      roundSeed: finishedSeasonNum,
      forceSign: true,
    });
  }

  // 시즌 종료 프랜차이즈 지수(0~100) 및 5단계 보호 등급 재평가
  reevaluateLeagueFranchiseProtectionInPlace(next);

  const nextSeasonNum = next.season + 1;
  next.season = nextSeasonNum;
  next.currentDate = enterOffseasonFirst ? `${nextSeasonNum}-01-05` : `${nextSeasonNum}-01-01`;
  // 게임 내 현재 날짜와 생년월일 기준으로 전원 만 나이 재동기화 (시즌 전환 중복 증가 원천 차단)
  syncAllAgesToDateInPlace(next, next.currentDate);
  next.draftClassYear = nextSeasonNum + 1;
  next.scheduleSource = 'PROJECTED';
  next.officialScheduleMeta = undefined;
  next.foreignReplacementsUsedByTeam = {};
  next.postponedRainoutGames = [];
  next.lastAutoFaDate = undefined;
  next.lastPeriodicTickBuckets = undefined;
  // 다음 시즌 시작 시 1회 한정 이전 시즌 뉴스 자동 삭제 (오프시즌 스토브리그 뉴스 season === nextSeasonNum 및 모든 선수·계약·수상 데이터 보존)
  prunePreviousSeasonNewsInPlace(next, nextSeasonNum);
  next.seasonArcInitializedSeason = undefined;
  if (typeof next.label === 'string' && next.label.includes(String(finishedSeasonNum))) {
    next.label = next.label.replace(String(finishedSeasonNum), String(nextSeasonNum));
  }
  next.gamesPlayed = 0;
  next.currentSeriesIndex = 0;
  next.phase = enterOffseasonFirst ? 'OFFSEASON' : 'REGULAR_SEASON';
  next.offseasonRolledOverSeason = enterOffseasonFirst ? nextSeasonNum : undefined;
  next.lastCompletedSeasonSettlement = preservedSettlement;
  next.previousStandingsRanks = undefined;
  if (!(enterOffseasonFirst && next.faCompetition?.season === nextSeasonNum)) {
    next.faCompetition = undefined;
  }
  next.offseasonStep = enterOffseasonFirst ? 'AWARDS_AND_EVAL' : undefined;
  next.offseasonStep8 = enterOffseasonFirst ? 'SETTLEMENT' : undefined;
  next.completedOffseasonSteps8 = [];
  next.pendingAwardsCeremonySeason = null;
  next.legendTradeBlockSeason = undefined;
  next.legendTradeBlockPlayerIds = undefined;
  // 이미 공시 완료된 시즌은 직전 종료 시즌(finishedSeasonNum)이며, 다가오는 nextSeasonNum을 미리 잠그지 않음!
  next.faReleasedSeason = enterOffseasonFirst ? finishedSeasonNum : undefined;
  // 오프시즌 우선 진입(연도 전환) 시에는 유효한 대기 트레이드 제안을 일괄 삭제하지 않고 정산 후 유효성만 검증해 보존
  if (!enterOffseasonFirst) {
    next.incomingTradeOffers = [];
  }
  next.nextSeasonDraftOrder =
    enterOffseasonFirst && finishedStandings.length === activeTeams.length
      ? [...finishedStandings].reverse().map((r) => r.teamId)
      : undefined;
  next.rainoutCount = 0;
  next.doubleheaderCount = 0;
  next.newsAttendanceBoostPct = 0;
  next.firedManagerTeamsThisSeason = [];
  next.gamesLedger = [];
  next.lastSeriesReport = null;
  next.coachSwapReports = [];
  ensureBenchCoachesInPlace(next);
  ensureLeagueAcquisitionsInPlace(next);
  const stadiumRollover = processStadiumOffseasonRolloverInPlace(next, finishedSeasonNum, nextSeasonNum);
  if (preservedSettlement && stadiumRollover.playerLoanRepaymentBillion > 0) {
    preservedSettlement.seasonExpenseBillion = Number(
      (preservedSettlement.seasonExpenseBillion + stadiumRollover.playerLoanRepaymentBillion).toFixed(1)
    );
    addSeasonReportExpenseInPlace(
      next,
      preservedSettlement.season,
      '구장 대출 상환',
      stadiumRollover.playerLoanRepaymentBillion
    );
  }

  // 직전 시즌 적자 판정 · 데드머니 연차 차감 · 시즌 손익 초기화를 차기 시즌 FA/외국인 계약금 집행 이전에 먼저 수행
  const endedInDeficit =
    next.finances.cashBalanceBillion !== null && next.finances.cashBalanceBillion < 0;
  next.finances.consecutiveDeficitSeasons = endedInDeficit
    ? (next.finances.consecutiveDeficitSeasons ?? 0) + 1
    : 0;

  // 시즌 운영 예산제: 결산 → 잔여 예산 모기업 반환 → 차기 예산 산정·배정 (전 구단 동일 규칙, 시즌 손익 초기화 이전)
  // 기존 세이브의 누적 현금도 이 시점에 새 예산 체계로 전환된다. (미지급 의무·계약·시설은 보존)
  if (next.finances.cashBalanceBillion !== null) {
    const budgetRanking = finishedStandings.map((r) => r.teamId);
    const userBudgetRec = settleAndAllocateSeasonBudgetsInPlace(
      next,
      finishedSeasonNum,
      nextSeasonNum,
      budgetRanking,
      career.postseason?.champion ?? null
    );
    if (userBudgetRec) {
      next.transactionLogs.unshift({
        id: `tx-budget-${nextSeasonNum}-${Date.now()}`,
        date: `${nextSeasonNum}-01-01`,
        type: '재정',
        teamId: next.playerTeamId,
        summary: describeSeasonBudgetHeadline(userBudgetRec),
        detail: `${finishedSeasonNum}시즌 결산 수입 ${userBudgetRec.settledRevenueBillion}억 · 지출 ${userBudgetRec.settledExpenseBillion}억${
          userBudgetRec.deficitBillion > 0
            ? ` · 적자 ${userBudgetRec.deficitBillion}억 중 ${userBudgetRec.deficitClawbackBillion}억 차기 예산에서 보전`
            : ''
        } · 시작 가용 예산 ${userBudgetRec.availableBillion}억`,
      });
    }
  }

  // 시즌 단위 구단 투자 프로그램 회비 자동 갱신 (새 예산에서 결제, 부족 시 감당 가능한 레벨로 자동 하향)
  renewClubInvestmentsForSeasonInPlace(next, nextSeasonNum);

  if (!endedInDeficit || (next.finances.cashBalanceBillion ?? 0) >= 0) {
    // 새 시즌 예산이 배정되면 직전 시즌 적자 지출 제한은 해제 (적자는 차기 예산 보전 차감으로 반영)
    next.finances.spendingFrozenReason = null;
    next.finances.cumulativeDeficitBillion = 0;
  } else if (next.finances.cashBalanceBillion !== null) {
    next.finances.cumulativeDeficitBillion = Number(
      Math.abs(next.finances.cashBalanceBillion).toFixed(2)
    );
    next.finances.spendingFrozenReason = `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
  }
  next.finances.deadMoneyEntries = (next.finances.deadMoneyEntries ?? [])
    .map((d) => {
      // 롤오버 전 오프시즌에 발생한 차기 시즌 이후 데드머니(firstChargeSeason >= nextSeasonNum)는 당해 시즌 미정산이므로 차감하지 않음
      if (typeof d.firstChargeSeason === 'number' && d.firstChargeSeason >= nextSeasonNum) {
        return d;
      }
      const nextRem = d.remainingSeasons - 1;
      return {
        ...d,
        remainingSeasons: nextRem,
        totalRemainingBillion: Number(Math.max(0, nextRem * d.annualObligationBillion).toFixed(2)),
      };
    })
    .filter((d) => d.remainingSeasons > 0);

  next.finances.ticketRevenueBillion = 0;
  next.finances.uniformRevenueBillion = 0;
  next.finances.franchiseMerchRevenueBillion = 0;
  next.finances.sponsorRevenueBillion = 0;
  next.finances.operatingExpenseBillion = 0;
  next.finances.maintenanceExpenseBillion = 0;
  next.finances.travelExpenseBillion = 0;
  next.finances.merchCogsBillion = 0;
  next.finances.payrollPaidBillion = 0;
  next.finances.incentivePaidBillion = 0;
  next.finances.signingBonusPaidBillion = 0;
  next.finances.optionBonusPaidBillion = 0;
  next.finances.compensationPaidBillion = 0;
  next.finances.compensationReceivedBillion = 0;
  next.finances.deadMoneyPaidBillion = 0;
  next.finances.postingRevenueBillion = 0;
  next.finances.seasonRevenueBillion = 0;
  next.finances.seasonExpenseBillion = 0;
  next.finances.oneTimeSpendSeason = nextSeasonNum;
  next.finances.oneTimeSpendSeasonCount = 0;
  next.finances.oneTimeSpendLastKey = undefined;
  next.finances.usedSpendOfferIds = [];
  resetClubFinancesForNewSeasonInPlace(next, nextSeasonNum);
  next.totalRegularGames = activeTeams.length === 11 ? 140 : 144;
  next.schedule = generateRegularSeasonSchedule(
    next.seed + next.season,
    `${next.season}-03-28`,
    undefined,
    activeTeams
  );

  // 제11구단 창단 모드 시즌 전환 처리 (구단 역사 기록 · 2028 특별 지원금 · 2029 특례 종료 · 5년 예치금 반환 · 엔트리 특례 종료 이벤트 없음)
  if (next.expansion) {
    const expRow = finishedStandings.find((r) => r.teamId === '신생');
    if (expRow && !next.expansion.clubSeasonRecords.some((r) => r.season === finishedSeasonNum)) {
      const mgr = (next.coaches['신생'] ?? []).find((c) => c.role === '감독')?.name ?? '미선임';
      const capId = next.teams['신생']?.leadership?.captainPlayerId;
      const captainName = capId ? next.players[capId]?.name : undefined;
      const isChamp = next.postseason?.champion === '신생';
      next.expansion.clubSeasonRecords.push({
        season: finishedSeasonNum,
        rank: expRow.rank,
        wins: expRow.wins,
        losses: expRow.losses,
        draws: expRow.draws,
        winPct: expRow.pct,
        managerName: mgr,
        captainName,
        postseasonResult: isChamp
          ? '한국시리즈 우승'
          : (next.postseason?.standingsSeed ?? []).includes('신생')
          ? '포스트시즌 진출'
          : '정규시즌 마감',
        championship: isChamp,
        highlights: [
          `${finishedSeasonNum}시즌 정규 ${expRow.rank}위 (${expRow.wins}승 ${expRow.losses}패 ${expRow.draws}무)`,
        ],
      });
    }

    // 특별 지원금 지급 (2028 최대 15억 · 2029+ 종료 · 총 연간 운영비 최대 180억 제한 · 중복 지급 방지)
    const expFin = next.expansion.finances;
    if (expFin.specialSupportBySeason[nextSeasonNum] === undefined) {
      const { supportBillion, effectiveBudgetBillion } = computeExpansionSpecialSupportForSeason(
        nextSeasonNum,
        expFin.baseAnnualOperatingBudgetBillion
      );
      expFin.specialSupportBySeason[nextSeasonNum] = supportBillion;
      expFin.effectiveAnnualOperatingBudgetBillion = effectiveBudgetBillion;
      next.finances.ownerBudgetCapBillion = effectiveBudgetBillion;
      if (supportBillion > 0 && next.finances.cashBalanceBillion !== null) {
        next.finances.cashBalanceBillion = Number(
          (next.finances.cashBalanceBillion + supportBillion).toFixed(2)
        );
        pushNews(next, {
          date: `${nextSeasonNum}-01-10`,
          category: '구단사건',
          headline: `[신생 구단 지원] ${nextSeasonNum}시즌 KBO 신생 구단 특별 지원금 ${supportBillion.toFixed(1)}억 원 지급`,
          body: `${next.expansion.profile.name}에 ${nextSeasonNum}시즌 특별 지원금 ${supportBillion.toFixed(1)}억 원이 지급되어 연간 운영 예산 ${effectiveBudgetBillion.toFixed(1)}억 원(상한 180억)이 확정되었습니다.`,
          teamId: '신생',
          isHighlight: true,
        });
      }
    }

    // 2028시즌 진입 시: 2029시즌 외국인 추가 슬롯·신인 특별 지명권·특별 지원금 종료 사전 안내 (엔트리 특례 없음)
    if (nextSeasonNum === 2028 && next.expansion.expirationNoticeSentSeason !== 2028) {
      next.expansion.expirationNoticeSentSeason = 2028;
      pushNews(next, {
        date: `${nextSeasonNum}-02-01`,
        category: '규정·웨이버',
        headline: `[사전 안내] 2029시즌 신생 구단 외국인 추가 슬롯 · 신인 우선 지명 · 특별 지원 종료 예정`,
        body: `2028시즌은 신생 구단 특례 마지막 해(일반 외국인 4명+아시아쿼터 1명 · 신인 우선 지명 2장 · 특별 지원금 최대 15억)입니다. 2029시즌부터는 기존 구단과 동일하게 일반 외국인 3명+아시아쿼터 1명 및 일반 드래프트 규정이 적용됩니다.`,
        teamId: '신생',
        isHighlight: true,
      });
    }

    // 2029시즌 진입 시: 일반 외국인 4명 특례 종료 -> 4명 이상 보유 시 선수 삭제 없이 사용자 정리 대기 플래그 설정
    if (nextSeasonNum >= next.expansion.foreignExtraSlotEndSeason) {
      const currentRegularForeigns = Object.values(next.players).filter(
        (p) =>
          p.teamId === '신생' &&
          p.category === '외국인' &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보'
      );
      if (currentRegularForeigns.length > 3) {
        next.expansion.foreignQuotaTrimRequired = true;
        pushNews(next, {
          date: `${nextSeasonNum}-01-12`,
          category: '이적·계약',
          headline: `[외국인 특례 종료] ${nextSeasonNum}시즌 일반 외국인 한도 3명 적용 — 보유 선수 정리 필요`,
          body: `현재 일반 외국인 선수 ${currentRegularForeigns.length}명을 보유 중입니다. 기존 계약 선수는 임의 삭제되지 않으며, 외국인 관리 화면에서 재계약 포기 또는 방출 대상을 직접 결정해 주세요.`,
          teamId: '신생',
          isHighlight: true,
        });
      } else {
        next.expansion.foreignQuotaTrimRequired = false;
      }
    }

    // 5년간 참가 자격 유지 완료 (2027~2031 완주 -> 2032시즌 개막) 시 가입 예치금 100억 반환
    if (
      !expFin.securityDepositRefunded &&
      nextSeasonNum >= expFin.securityDepositRefundSeason
    ) {
      expFin.securityDepositRefunded = true;
      expFin.securityDepositRestricted = false;
      if (next.finances.cashBalanceBillion !== null) {
        next.finances.cashBalanceBillion = Number(
          (next.finances.cashBalanceBillion + expFin.securityDepositBillion).toFixed(2)
        );
      }
      pushNews(next, {
        date: `${nextSeasonNum}-01-15`,
        category: '구단사건',
        headline: `[예치금 반환] KBO 5년 참가 자격 충족 — 가입 예치금 ${expFin.securityDepositBillion}억 원 반환 완료`,
        body: `${next.expansion.profile.name}이(가) 5시즌 연속 정상 참가 자격을 충족하여 제한 자금으로 보관되던 KBO 가입 예치금 ${expFin.securityDepositBillion}억 원이 구단 계좌로 반환되었습니다.`,
        teamId: '신생',
        isHighlight: true,
      });
    }
  }

  // AI 구단 스프링캠프·특훈 대응 육성 (오프시즌 단계 진행 여부와 무관하게 시즌당 1회 보장)
  // 전용 RNG 스트림 사용: 시즌 전환의 기존 난수 순서(MLB 진출·FA 등)를 바꾸지 않음
  applyAiClubCampDevelopmentInPlace(
    next,
    new SeededRng((next.seed + nextSeasonNum * 7919 + 4243) >>> 0),
    nextSeasonNum,
    `${nextSeasonNum}-02-20`
  );

  // Complete any in-progress overseas trainings & national team duties before opening day
  processOverseasTrainingReturns(next, rng, `${next.season}-02-20`, true);
  next.activeNationalTeamDuty = null;
  for (const pl of Object.values(next.players)) {
    pl.nationalTeamDuty = null;
  }

  // #9: 새 시즌 개막 육성선수 영입 후보 풀 갱신 (코치 추천용)
  ensureSeasonDevelopmentalMarket(next, true);

  // #5: KBO 실행위원회 매년 규칙 자동 추가·수정·폐지 + #20 리그 투고타저/타고투저 환경 갱신
  evolveAnnualKboRules(next, rng);
  next.leagueEnv = buildLeagueEnvironment(nextSeasonNum, next.seed + nextSeasonNum * 13);
  next.offseasonStep12 = 'FINAL_SETTLEMENT';
  next.completedOffseasonSteps12 = [];
  next.offseasonStep8 = 'SETTLEMENT';
  next.completedOffseasonSteps8 = [];
  // 동일 스토브리그(이전 시즌 오프시즌)에서 이미 AI 오프시즌을 처리한 상태로 연도 롤오버 오프시즌에 진입한 경우 이중 실행 방지
  next.aiOffseasonProcessedSeason =
    enterOffseasonFirst && career.aiOffseasonProcessedSeason === career.season
      ? nextSeasonNum
      : undefined;
  next.aiOffseasonLogSummary = [];
  const hasPreRunSpringCampForNextSeason =
    next.springCamp?.season === nextSeasonNum && Boolean(next.springCamp.campCompleted);
  if (!hasPreRunSpringCampForNextSeason) {
    next.springCamp = {
      season: nextSeasonNum,
      location: null,
      intensity: '균형',
      costBillion: 0,
      invitedProspectIds: [],
      campCompleted: false,
      exhibitionGames: [],
    };
  }

  // #2: 타 구단 KBO 특급 스타 오프시즌 MLB 진출 처리 (오프시즌 진입 시 이미 처리되었으면 중복 실행 방지)
  processOffseasonOtherClubMlbPostings(next, rng, {
    seasonKey: finishedSeasonNum,
    postingDate: `${finishedSeasonNum}-12-10`,
  });

  // 웨이버 미영입 자유계약선수 계약 제한 해제 + 장기 미계약 정리 + 8/1 이후 PS 제한 해제
  unlockUnclaimedFreeAgentsForNewSeasonInPlace(next, nextSeasonNum, `${nextSeasonNum}-03-01`, rng);

  // 아마추어 고교·대학 진급/진로 및 해외파 선수 연차·성적·계약·방출 처리 후 해외 복귀 시장·MLB 현황 동기화
  advanceAmateurAndOverseasSeasonInPlace(next, rng);
  syncEligibleAlumniToOverseasReturnPoolInPlace(next);
  for (const exp of next.mlbExports ?? []) {
    exp.mlbGames = 0;
    exp.mlbHR = 0;
    exp.mlbWins = 0;
    exp.mlbSO = 0;
  }
  syncMlbExportsWithOverseasInPlace(next, `${nextSeasonNum}-03-01`);

  // 새 시즌(nextSeasonNum)에 열릴 차기 신인 드래프트(nextSeasonNum + 1)를 직전 시즌 최종 순위 역순 + 1R 제재 + 지명권 트레이드로 생성
  resetUlsanWhalesForNewSeason(next, nextSeasonNum);
  const nextDraftClassYear = nextSeasonNum + 1;
  if (!(next.draftState.season === nextDraftClassYear && next.draftState.completed)) {
    const prevDraftCompleted = Boolean(next.draftState?.completed);
    // 이미 완료된 이전 연도 드래프트에서 소진된 지명권 트레이드 기록 정리 (차기 연도 대상 트레이드는 보존)
    if (Array.isArray(next.tradedDraftPicks)) {
      next.tradedDraftPicks = next.tradedDraftPicks.filter((t) => {
        if (t.targetDraftSeason !== undefined) {
          return t.targetDraftSeason >= nextDraftClassYear;
        }
        return !prevDraftCompleted;
      });
    }
    const penaltyRes = applyCompetitiveBalanceDraftPenalties(next, nextDraftClassYear, reverseOrder);
    next.draftState = createFreshDraftState(
      nextDraftClassYear,
      next.seed + nextDraftClassYear,
      penaltyRes.baseOrder,
      {
        isExpansion11: isExpansionCareer(next),
        round1OrderOverride: penaltyRes.penaltyNotes.length > 0 ? penaltyRes.round1Order : undefined,
      }
    );
    if (penaltyRes.penaltyNotes.length > 0) {
      next.draftState.round1DraftOrder = penaltyRes.round1Order;
      next.draftState.round1PenaltyNotes = penaltyRes.penaltyNotes;
    }
    next.draftState.candidates = integrateAmateurAndOverseasIntoDraftCandidates(
      next,
      next.draftState.candidates,
      nextDraftClassYear
    );
    injectUndraftedUlsanPlayersIntoDraft(next, next.draftState);
    ensureDraftPickProvenanceInPlace(next);
  }
  // 스토브리그 동안 AI 구단끼리 성사된 트레이드 (직전 시즌 최종 순위 기준) & AI 구조화 장기계약 연장
  processOffseasonAiClubTradesInPlace(next, [...reverseOrder].reverse());
  runAiStructuredLongTermExtensionsInPlace(next, rng, `${next.season}-01-20`);
  // 매년 신규 구단 유니폼 발표(#17) 및 고교/대학 최대어·드래프트 초청자 선정(#21)
  unveilAnnualClubUniformsInPlace(next);
  selectAnnualTopAmateurProspectsInPlace(next, true);
  // 우승 보너스 예산은 시즌 운영 예산제(전년도 성적 반영 · 변동 폭 제한)로 통합되어 별도 +10% 증액은 폐지 (플래그만 초기화)
  for (const tid of activeTeams) {
    if (next.teams[tid]) next.teams[tid].championshipBudgetBoostPct = 0;
  }
  next.virtualForeignMarket = generateVirtualForeignMarket(
    next.season,
    next.seed + next.season * 17,
    collectUsedVirtualPortraitUrls(next.players)
  );
  if (!next.championHistory || next.championHistory.length === 0) {
    next.championHistory = HISTORICAL_BASELINE_CHAMPIONS.map((c) => ({ ...c }));
  }

  // Reset all active Futures League standings (12 teams standard / 13 teams expansion)
  for (const fid of getActiveFuturesTeamIds(next)) {
    const meta = FUTURES_TEAMS_META[fid];
    next.futuresStandings![fid] = {
      teamId: fid,
      division: meta.division,
      officialName: meta.officialName,
      homeCity: meta.homeCity,
      games: 0,
      wins: 0,
      losses: 0,
      draws: 0,
    };
  }

  // Refresh other 9 clubs' sponsors autonomously for the new season (#10)
  if (!next.otherClubSponsors) next.otherClubSponsors = {};
  for (const tid of activeTeams) {
    if (tid === next.playerTeamId) continue;
    const choices = getTeamSponsorChoices(tid);
    const chosen = rng.pick(choices);
    if (chosen) next.otherClubSponsors[tid] = chosen.name;
  }

  // Fresh Owner Evaluation goal for the new season (오프시즌 우선 진입 시에는 직전 시즌 구단주 평가를 2단계 확인용으로 보존)
  if (enterOffseasonFirst && preservedOwnerEvalForOffseason) {
    next.ownerEval = preservedOwnerEvalForOffseason;
  } else {
    const prevTrust = next.ownerEval?.ownerTrust ?? 68;
    next.ownerEval = buildInitialOwnerEval(next.playerTeamId, next.season);
    next.ownerEval.ownerTrust = Math.max(40, Math.min(95, prevTrust));
  }

  next.postseason = {
    active: false,
    currentRound: 'NONE',
    standingsSeed: [],
    seriesHistory: [],
    currentSeries: null,
    champion: null,
    ksMvp: null,
    championEvent: null,
  };

  const retiredNames: string[] = [];
  const retiredPlayers: Player[] = [];
  let offseasonGrownCount = 0;
  let offseasonDeclinedCount = 0;

  // =========================================================================
  // #0. KBO 외국인·아시아쿼터 정상급 활약 선수 자동 MLB 역수출 진출
  //     (오프시즌 진입 시 이미 처리되지 않은 선수들을 시즌 스탯 초기화 직전 전 10구단 일괄 처리)
  // =========================================================================
  processForeignPlayersMlbExportInPlace(next, rng, {
    dateStr: `${nextSeasonNum - 1}-12-08`,
    nextSeasonNum,
  });

  // 새 시즌 전환 시 리그 전체 예상치 못한 스타 각성 추적기 초기화 및 미완료 각성/임시상승세 정산
  rolloverUnexpectedBreakoutsForNewSeasonInPlace(next, nextSeasonNum, rng);

  // 미합류 신인 드래프트 지명 선수 안전 합류 처리 (오프시즌 진입 시 이미 합류됐다면 중복 없이 통과)
  joinPendingDraftedRookiesInPlace(next, {
    dateStr: `${finishedSeasonNum}-11-12`,
    targetJoinSeason: nextSeasonNum,
  });

  // 상무 정기 선발 심사용 직전 시즌 1군·2군 성적 스냅샷 (시즌 기록 초기화 전에 캡처)
  const sangmuScreeningById = new Map<string, SangmuScreening>();
  for (const p of Object.values(next.players)) {
    if (p.category === '국내' && (p.militaryStatus === '미필' || p.militaryStatus === '입대 예정') && p.age <= 28) {
      sangmuScreeningById.set(p.id, computeSangmuScreening(p, { currentSeason: finishedSeasonNum }));
    }
  }

  const lockedSeasonsSet = new Set(next.lockedHistoricalSeasons ?? []);
  lockedSeasonsSet.add(finishedSeasonNum);
  next.lockedHistoricalSeasons = Array.from(lockedSeasonsSet).sort((a, b) => a - b);

  for (const p of Object.values(next.players)) {
    if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') {
      // 직전 시즌 KBO 출전 기록이 남아있으면 통산·연도별 공식 성적에 1회 반영한 뒤 새 시즌 스탯 및 구단 잔류 상태를 완전히 초기화
      if (hasNonEmptySeasonStats(p)) {
        ensurePlayerRichMetadata(p);
        commitSeasonStatsToCareer(p, finishedSeasonNum);
      }
      resetPlayerSeasonStatsInPlace(p);
      detachDepartedPlayerFromClubInPlace(next, p);
      continue;
    }

    // 비시즌 유망주 성장 현실화용 시즌 실전 출전·성적 스냅샷 (commitSeasonStatsToCareer가 twoWayAltStats를 비우기 전 먼저 캡처!)
    const preCommitTwoWayAltStats = p.twoWayAltStats;

    // #6: Permanently commit finished season stats into careerStats & historicalSeasons BEFORE wiping stats
    ensurePlayerRichMetadata(p);
    commitSeasonStatsToCareer(p, finishedSeasonNum);

    let hadMeaningful1st = false;
    let hadPartial1st = false;
    let strong1stPerf = false;
    let poor1stPerf = false;
    let hadMeaningful2nd = false;
    let strong2ndPerf = false;
    const isTwoWayGrowth = Boolean(p.isTwoWay);
    if (isTwoWayGrowth) {
      const bSrc =
        p.role === '타자'
          ? (p.stats as BatterStats)
          : preCommitTwoWayAltStats && 'AB' in preCommitTwoWayAltStats
            ? (preCommitTwoWayAltStats as BatterStats)
            : null;
      const pSrc =
        p.role === '투수'
          ? (p.stats as PitcherStats)
          : preCommitTwoWayAltStats && 'outs' in preCommitTwoWayAltStats
            ? (preCommitTwoWayAltStats as PitcherStats)
            : null;
      const bPa = bSrc?.PA ?? 0;
      const bOps = bSrc ? calcOPS(bSrc) : null;
      const pOuts = pSrc?.outs ?? 0;
      const pEra = pSrc ? calcERA(pSrc.ER, pOuts) : null;

      if (bOps !== null && bPa >= 60) {
        const sScore = Math.max(45, Math.min(98, Math.round(60 + (bOps - 0.65) * 85)));
        p.recent3YrScore = Math.round(((p.recent3YrScore ?? p.ability) * 2 + sScore) / 3);
      }
      if (pEra !== null && pOuts >= 45) {
        const sScore = Math.max(45, Math.min(98, Math.round(92 - (pEra - 2.2) * 11)));
        p.recent3YrScore = Math.round(((p.recent3YrScore ?? p.ability) * 2 + sScore) / 3);
      }
      const hadBat1st = bPa >= 45;
      const hadPit1st = pOuts >= 36;
      const strongBat1st = hadBat1st && bOps !== null && bOps >= 0.74;
      const strongPit1st = hadPit1st && pEra !== null && pEra <= 3.95;
      const poorBat1st = bPa >= 65 && bOps !== null && bOps < 0.60;
      const poorPit1st = pOuts >= 54 && pEra !== null && pEra > 5.6;

      hadMeaningful1st = hadBat1st || hadPit1st;
      hadPartial1st = !hadMeaningful1st && (bPa >= 15 || pOuts >= 15 || (bSrc?.G ?? 0) >= 10 || (pSrc?.G ?? 0) >= 6);
      strong1stPerf = strongBat1st || strongPit1st;
      poor1stPerf =
        hadMeaningful1st &&
        (!hadBat1st || poorBat1st) &&
        (!hadPit1st || poorPit1st);

      const fs = p.futuresStats;
      if (fs && (fs.G >= 12 || fs.AB >= 40 || fs.outs >= 36)) {
        hadMeaningful2nd = true;
        let fStrong = false;
        if (fs.AB >= 40) {
          const fBb = fs.BB ?? Math.round(fs.AB * 0.09);
          const fPa = Math.max(1, fs.PA ?? fs.AB + fBb);
          const fOps =
            (fs.H + fBb) / fPa +
            (fs.H + (fs.B2 ?? 0) + (fs.B3 ?? 0) * 2 + fs.HR * 3) / Math.max(1, fs.AB);
          if (fOps >= 0.76) fStrong = true;
        }
        if (fs.outs >= 36) {
          const fEra = calcERA(fs.ER, fs.outs);
          if (fEra !== null && fEra <= 3.6) fStrong = true;
        }
        strong2ndPerf = fStrong;
      }
    } else if (p.role === '타자') {
      const b = p.stats as BatterStats;
      const pa = b.PA ?? 0;
      const ops = calcOPS(b);
      if (ops !== null && pa >= 80) {
        const sScore = Math.max(45, Math.min(98, Math.round(60 + (ops - 0.65) * 85)));
        p.recent3YrScore = Math.round(((p.recent3YrScore ?? p.ability) * 2 + sScore) / 3);
      }
      hadMeaningful1st = pa >= 65;
      hadPartial1st = !hadMeaningful1st && (pa >= 18 || (b.G ?? 0) >= 12);
      strong1stPerf = hadMeaningful1st && ops !== null && ops >= 0.76;
      poor1stPerf = pa >= 75 && ops !== null && ops < 0.62;
      const fs = p.futuresStats;
      if (fs && (fs.G >= 18 || fs.AB >= 55)) {
        hadMeaningful2nd = true;
        const fBb = fs.BB ?? Math.round(fs.AB * 0.09);
        const fPa = Math.max(1, fs.PA ?? fs.AB + fBb);
        const fOps = (fs.H + fBb) / fPa + (fs.H + (fs.B2 ?? 0) + (fs.B3 ?? 0) * 2 + fs.HR * 3) / Math.max(1, fs.AB);
        strong2ndPerf = fOps >= 0.8;
      }
    } else {
      const ps = p.stats as PitcherStats;
      const outs = ps.outs ?? 0;
      const era = calcERA(ps.ER, outs);
      if (era !== null && outs >= 60) {
        const sScore = Math.max(45, Math.min(98, Math.round(92 - (era - 2.2) * 11)));
        p.recent3YrScore = Math.round(((p.recent3YrScore ?? p.ability) * 2 + sScore) / 3);
      }
      hadMeaningful1st = outs >= 51;
      hadPartial1st = !hadMeaningful1st && (outs >= 18 || (ps.G ?? 0) >= 8);
      strong1stPerf = hadMeaningful1st && era !== null && era <= 3.85;
      poor1stPerf = outs >= 60 && era !== null && era > 5.5;
      const fs = p.futuresStats;
      if (fs && (fs.G >= 10 || fs.outs >= 48)) {
        hadMeaningful2nd = true;
        const fEra = calcERA(fs.ER, fs.outs);
        strong2ndPerf = fEra !== null && fEra <= 3.4;
      }
    }
    const isBenchStagnant =
      p.rosterTier === '1군' && !hadMeaningful1st && !hadPartial1st && !hadMeaningful2nd && p.age <= 25;

    const isIncomingDraftRookie =
      p.acquisitionInfo?.type === '드래프트' && p.acquisitionInfo?.draftYear === nextSeasonNum;
    const isIncomingForeignSigning =
      (p.category === '외국인' || p.category === '아시아쿼터') &&
      p.contract.startSeason === nextSeasonNum &&
      (p.clubTenureSeasons ?? 1) <= 1 &&
      (p.acquiredSeason === nextSeasonNum ||
        ((p.acquisitionInfo?.type === '외국인' || p.acquisitionInfo?.type === '아시아쿼터') &&
          p.acquisitionInfo?.draftYear === nextSeasonNum));
    const isIncomingPreRolloverTransfer =
      p.signedAsFaSeason === nextSeasonNum ||
      p.acquiredSeason === nextSeasonNum ||
      p.faCompensationTransferredSeason === nextSeasonNum;

    // 나이는 syncAllAgesToDateInPlace(next, `${nextSeasonNum}-01-01`)에서 생년월일 기준으로 이미 정확 동기화됨 (중복 +1 방지)
    // 차기 시즌 신인·신규 외국인은 데뷔 전 연도 전환에서 1군 서비스 연차가 선반영되지 않도록 제외
    if (
      next.lastServiceCreditedSeason !== finishedSeasonNum &&
      !isIncomingDraftRookie &&
      !isIncomingForeignSigning
    ) {
      p.serviceYears += p.rosterTier === '1군' ? 1 : 0;
    }
    if (p.category === '국내') {
      const minDaysForService = (p.serviceYears ?? 0) * 145 + (p.nationalTeamBonusDays ?? 0);
      if ((p.registrationDays ?? 0) < minDaysForService) {
        p.registrationDays = minDaysForService;
      }
    }
    if (
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      !isIncomingPreRolloverTransfer &&
      !isIncomingDraftRookie &&
      !isIncomingForeignSigning
    ) {
      p.clubTenureSeasons = getPlayerClubTenureSeasons(p) + 1;
    }
    p.seasonRatingDelta = 0;
    p.lastEvaluatedAtTeamGames = 0;
    p.fatigue = 0;
    p.form = hasPreRunSpringCampForNextSeason ? Math.max(0, p.form) : 0;
    p.injury = null;
    p.rehabGamesLeft = 0;
    p.postedThisYear = false;
    p.postingRequested = false;
    p.postingBlockedUntilNextNov = false;
    p.tradeRequested = false;
    p.contract.incentivePaid = false;
    p.contract.optionBonusPaidBillion = 0;
    p.ktSeriesBatting = undefined;
    p.stats = p.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false);
    p.postseasonStats = p.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false);
    p.twoWayAltStats = undefined;
    p.twoWayAltPostseasonStats = undefined;
    p.futuresStats = emptyFuturesStats();
    if (p.role === '투수' || p.isTwoWay) {
      p.lastPitchedRound = -5;
      p.lastPitchedDate = undefined;
      p.consecutivePitchDays = 0;
      p.recent3DayPitches = 0;
      p.recentPitchLog = [];
      p.starterUsageType = undefined;
    }
    if (p.role === '타자' || p.isTwoWay) {
      p.lastPlayedRound = undefined;
      p.lastPlayedDate = undefined;
      p.benchIdleGames = 0;
    }

    // #1 & #8 + 선수별 성장 속도·출전 기회·실제 성적·훈련 태도·코칭 기반 현실적 비시즌 유망주 성장
    const injHist = p.injuryHistoryCount ?? 0;
    const curve = p.growthCurveProfile ?? '표준';
    const baseGrowthMaxAge = curve === '대기만성' ? 28 : curve === '조기개화' ? 23 : 26;
    const growthMaxAge = isTwoWayGrowth ? Math.max(baseGrowthMaxAge, 28) : baseGrowthMaxAge;
    const headroom = Math.max(0, p.potential - p.ability);
    const workEthic = p.ootpRatings?.personality.workEthic ?? 62;
    const staff = next.coaches?.[p.teamId] ?? [];
    const hitCoach = staff.find((c) => c.role === '타격코치');
    const pitchCoach = staff.find((c) => c.role === '투수코치');
    const hitCoachDev = hitCoach?.subRatings?.slumpCare ?? hitCoach?.developmentRating ?? hitCoach?.ability ?? 74;
    const pitchCoachDev = pitchCoach?.subRatings?.development ?? pitchCoach?.developmentRating ?? pitchCoach?.ability ?? 74;
    const coachDev = isTwoWayGrowth
      ? Math.max(hitCoachDev, pitchCoachDev)
      : p.role === '타자'
        ? hitCoachDev
        : pitchCoachDev;

    // 연속 성장 정체 시즌 (군 복무·데뷔 전 신인 제외) — 잠재력 하락은 여러 시즌 정체가 이어진 경우에만
    const growthProtected = isRookieGrowthProtected(p, finishedSeasonNum);
    const stagnantSeasons = computeStagnantSeasons(p, {
      strongPerf: strong1stPerf || strong2ndPerf,
      excluded: p.category !== '국내' || isMilitaryServing(p.militaryStatus) || p.draftYear === nextSeasonNum,
    });

    let baseGrowthProb =
      curve === '조기개화'
        ? p.age <= 22
          ? 0.48
          : 0.34
        : curve === '대기만성'
          ? p.age >= 23
            ? 0.44
            : 0.28
          : p.age <= 24
            ? 0.38
            : 0.28;

    // 실전 출전 기회·성적·훈련·코칭 반영 (1군 간헐적 출장 유망주도 어빌·훈련에 따라 꾸준히 성장, 완전 미출전만 완만 둔화)
    if (hadMeaningful1st) baseGrowthProb += strong1stPerf ? 0.18 : 0.09;
    else if (hadPartial1st) baseGrowthProb += p.ability < 70 ? 0.10 : 0.06;
    else if (hadMeaningful2nd) baseGrowthProb += strong2ndPerf ? 0.12 : 0.05;
    else if (isBenchStagnant) baseGrowthProb *= isTwoWayGrowth ? 0.8 : 0.68;

    // 보호 기간 신인은 부진해도 1군 경험에 따른 성장 기회를 유지
    if (poor1stPerf && !growthProtected) baseGrowthProb -= 0.14;
    if (p.trainingFocus) baseGrowthProb += isTwoWayGrowth ? 0.08 : 0.04;
    if (isTwoWayGrowth) baseGrowthProb += 0.22;
    baseGrowthProb += (workEthic - 60) * 0.0035 + (coachDev - 74) * 0.0035;
    baseGrowthProb = Math.max(0.06, Math.min(isTwoWayGrowth ? 0.90 : 0.72, baseGrowthProb));

    // OVR 78+ 최상위 구간 인플레이션 방지: 고구간일수록 비시즌 자연 상승 확률 엄격 축소 (투타겸업 유망주는 완만 적용)
    const growthProb =
      p.ability >= 85
        ? baseGrowthProb * (isTwoWayGrowth ? 0.25 : 0.08)
        : p.ability >= 82
          ? baseGrowthProb * (isTwoWayGrowth ? 0.48 : 0.18)
          : p.ability >= 80
            ? baseGrowthProb * (isTwoWayGrowth ? 0.68 : 0.32)
            : p.ability >= 78
              ? baseGrowthProb * (isTwoWayGrowth ? 0.82 : 0.55)
              : baseGrowthProb;
    const agingOffset = curve === '철강왕' ? 2 : curve === '대기만성' ? 1 : curve === '조기개화' ? -1 : 0;

    // 유스 육성 현실화: 잠재 여유가 큰 젊은 유망주는 출전 여부와 무관하게 비시즌 자연 성숙 기회 보장 (전 구단 동일 적용)
    const youthMatureProb =
      p.ability >= 78
        ? 0
        : p.age <= 23 && headroom >= 8
          ? 0.8
          : p.age <= 26 && headroom >= 6
            ? 0.6
            : curve === '대기만성' && p.age <= 28 && headroom >= 6
              ? 0.55
              : 0;
    const effectiveGrowthProb = Math.max(growthProb, youthMatureProb);

    // 데뷔 전 신인(이번 전환으로 입단하는 지명 선수 · 실전 기록 없음)은 비시즌 자연 성장 제외
    // → 지명 OVR 그대로 데뷔 시즌을 시작하고, 성장은 입단 후 출전·훈련·캠프로만 이루어짐
    const isPreDebutRookie =
      p.draftYear === nextSeasonNum &&
      (p.serviceYears ?? 0) <= 0 &&
      !hadMeaningful1st &&
      !hadMeaningful2nd;

    if (!isPreDebutRookie && p.age <= growthMaxAge && headroom >= 2 && rng.next() < effectiveGrowthProb) {
      let gain = 1;
      if (isTwoWayGrowth && headroom >= 6 && (hadMeaningful1st || hadMeaningful2nd)) {
        gain = p.ability < 72 && rng.next() < 0.55 ? 3 : 2;
      } else if (isTwoWayGrowth && headroom >= 4 && rng.next() < 0.65) {
        gain = 2;
      } else if (
        p.ability < 66 &&
        headroom >= 10 &&
        (strong1stPerf || strong2ndPerf) &&
        rng.next() < 0.32
      ) {
        gain = 2;
      } else if (
        p.ability < 74 &&
        headroom >= 8 &&
        (strong1stPerf || (curve === '조기개화' && hadMeaningful1st)) &&
        rng.next() < 0.28
      ) {
        gain = 2;
      }
      // 연령·잠재 여유(headroom) 비례 자연 성숙: 19세 OVR 48 평균 신인 → 23~24세 60대 진입, 상위 지명 고포텐은 70대 도달 가능
      const matureRate =
        p.age <= 20
          ? 0.15
          : p.age <= 22
            ? 0.13
            : p.age <= 24
              ? 0.1
              : curve === '대기만성' && p.age <= 28
                ? 0.09
                : 0.06;
      const matureMult = Math.max(
        0.6,
        1 +
          (workEthic - 60) * 0.008 +
          (coachDev - 74) * 0.008 +
          (hadMeaningful1st || hadMeaningful2nd ? 0.15 : hadPartial1st ? 0.10 : 0) +
          (strong1stPerf || strong2ndPerf ? 0.15 : 0) -
          (isBenchStagnant ? 0.12 : 0) -
          injHist * 0.08
      );
      const matureGain = Math.round(headroom * matureRate * matureMult * (0.7 + rng.next() * 0.6));
      // 최상위 구간 인플레이션 방지 (OVR 80+ 최대 +1, 70~79 최대 +2, 65~69 최대 +3, 그 아래 최대 +5)
      const matureCap = p.ability >= 80 ? 1 : p.ability >= 70 ? 2 : p.ability >= 65 ? 3 : 5;
      gain = Math.max(gain, Math.min(matureGain, matureCap));
      gain = Math.min(gain, headroom);
      const expLabel = hadMeaningful1st
        ? strong1stPerf
          ? '1군 활약'
          : '1군 실전'
        : hadPartial1st
          ? '1군 동행·교체 출장'
          : hadMeaningful2nd
            ? strong2ndPerf
              ? '2군 활약'
              : '2군 실전'
            : '훈련 성장';
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: nextSeasonNum,
        date: `${nextSeasonNum}-02-15`,
        ovrDelta: gain,
        potDelta: 0,
        reason: isTwoWayGrowth
          ? `비시즌 투타겸업 고속성장(${curve} · ${expLabel})`
          : `비시즌 유망주 성장(${curve} · ${expLabel})`,
        rng,
      });
      p.potentialTrend = gain >= 2 ? '급상승' : p.potentialTrend;
      offseasonGrownCount++;
    } else if (
      p.age >= 23 &&
      p.age <= 30 &&
      headroom >= 5 &&
      !growthProtected &&
      (stagnantSeasons >= STAGNANT_SEASONS_FOR_POT_DECLINE || (injHist >= 2 && p.age >= 24 && p.age <= 27 && headroom >= 8)) &&
      rng.next() < (injHist >= 2 ? 0.36 : stagnantSeasons >= 3 ? 0.7 : 0.5)
    ) {
      // 현실적 유망주 정체·도태 리스크 (2시즌 이상 성장 정체 또는 반복 부상 시에만 POT 완만 하향)
      const potTrim = injHist >= 2 || stagnantSeasons >= 3 ? -2 : -1;
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: nextSeasonNum,
        date: `${nextSeasonNum}-02-15`,
        ovrDelta: 0,
        potDelta: potTrim,
        reason:
          stagnantSeasons >= STAGNANT_SEASONS_FOR_POT_DECLINE
            ? `${stagnantSeasons}시즌 연속 성장 정체로 잠재력 조정`
            : '반복 부상 영향 비시즌 잠재력 정체',
        rng,
      });
      p.potentialTrend = '정체';
    } else if (p.age <= 23 && injHist >= 2 && rng.next() < 0.32) {
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: nextSeasonNum,
        date: `${nextSeasonNum}-02-15`,
        ovrDelta: 0,
        potDelta: -2,
        reason: '반복 부상 영향 비시즌 잠재력 정체',
        rng,
      });
      p.potentialTrend = '정체';
    } else if (p.age >= 38 + agingOffset || (p.age >= 36 + agingOffset && injHist >= 2)) {
      const drop = curve === '철강왕' ? 1 : rng.next() < 0.65 ? 2 : 1;
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: nextSeasonNum,
        date: `${nextSeasonNum}-02-15`,
        ovrDelta: -drop,
        potDelta: -drop,
        reason: `비시즌 베테랑 노쇠화(${p.age}세)`,
        rng,
      });
      p.potentialTrend = '하락';
      offseasonDeclinedCount++;
    } else if (p.age >= 33 + agingOffset && rng.next() < (curve === '철강왕' ? 0.3 : 0.46) + injHist * 0.07) {
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: nextSeasonNum,
        date: `${nextSeasonNum}-02-15`,
        ovrDelta: -1,
        potDelta: -1,
        reason: `비시즌 연령 저하(${p.age}세)`,
        rng,
      });
      p.potentialTrend = '하락';
      offseasonDeclinedCount++;
    }
    const grewThisOffseason = p.growthBaselineOvr !== undefined && p.ability > p.growthBaselineOvr;
    p.stagnantSeasons = grewThisOffseason ? 0 : stagnantSeasons;
    p.growthBaselineOvr = p.ability;
    p.seasonArc = undefined;
    p.overuse = { consecutiveStarts: 0, consecutivePitchDays: 0, highPitchCountGames: 0, recent7dPitches: 0, riskLevel: '정상' };
    p.salaryNegotiationStatus = undefined;
    p.demandedSalaryBillion = undefined;
    p.postseasonIneligibleSeason = undefined;

    // Realistic league-wide veteran retirement check (all 10 teams)
    const hasActivePendingExt = Boolean(
      p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= nextSeasonNum
    );
    const isContractExpiringOrFa =
      p.rosterTier === 'FA' || p.contract.status === '만료' || (p.contract.yearsRemaining ?? 0) <= 1;
    // KBO 현실 은퇴 연령 분포: 주전급은 30대 후반~40대 초반까지 활약 후 계약 만료·체력 저하 시 자연스럽게 은퇴 (FA 무한 루프 방지)
    const retireChance = (() => {
      if (hasActivePendingExt) return 0;
      const a = p.ability;
      let chance = 0;
      if (p.age >= 43) chance = a >= 76 ? 0.65 : 0.94;
      else if (p.age >= 41) chance = a <= 64 ? 0.78 : a <= 70 ? 0.56 : a <= 75 ? 0.36 : 0.22;
      else if (p.age >= 39) chance = a <= 58 ? 0.60 : a <= 64 ? 0.36 : a <= 70 ? 0.20 : 0.10;
      else if (p.age >= 37) chance = a <= 55 ? 0.42 : a <= 60 ? 0.22 : a <= 64 ? 0.08 : 0;
      else if (p.age >= 35) chance = a <= 49 ? 0.30 : a <= 53 ? 0.10 : 0;
      // 만 39세 이상에서 계약 만료/FA 시점에 도달하면 아름다운 은퇴 결심 확률 가산
      if (isContractExpiringOrFa && p.age >= 39 && chance > 0) {
        chance = Math.min(0.96, chance + (p.age >= 41 ? 0.14 : 0.09));
      }
      // 1군 핵심 전력은 만 40세 이하에서만 은퇴 확률 25% 완화 (41세 이상 노장은 1군이라도 자연 은퇴 허용)
      if (p.rosterTier === '1군' && p.age <= 40) chance *= 0.75;
      return chance;
    })();
    const shouldRetire = p.age >= 44 || (retireChance > 0 && rng.next() < retireChance);

    if (shouldRetire) {
      const retireClubId = p.rosterTier === 'FA' && p.formerTeamId ? p.formerTeamId : p.teamId;
      p.rosterTier = '은퇴';
      detachDepartedPlayerFromClubInPlace(next, p, p.teamId);
      retiredPlayers.push(p);
      // 은퇴선수 진로 자동 관리 배정 (#14 & #15 코치 연수)
      assignRetiredPlayerCareerInPlace(next, p, rng);
      // 프랜차이즈 스타는 은퇴 시 구단 레전드 명예의 전당에 자동 영구 등재
      inductPlayerToClubLegendsHofInPlace(next, p, false);
      if (retireClubId === next.playerTeamId) {
        retiredNames.push(`${p.name}(${p.age}세)`);
        // #38: Franchise star retirement ceremony record (중복 방지)
        if (
          (p.serviceYears >= 7 || p.ability >= 74 || getPlayerClubTenureSeasons(p) >= 6) &&
          !(next.retirementCeremonies ?? []).some((c) => c.playerId === p.id)
        ) {
          next.retirementCeremonies = [
            buildRetirementCeremony(p, nextSeasonNum - 1),
            ...(next.retirementCeremonies ?? []),
          ];
        }
      }
      continue;
    }

    // 오프시즌 미계약 FA 선수(소속팀 이탈 상태)는 타 구단 또는 원소속 구단과 개막 전 최종 계약 체결
    // 단, enterOffseasonFirst(다음 시즌 먼저 전환 후 오프시즌 단장실 진입)에서는 FA 시장 협상을 위해 그대로 유지
    if (p.rosterTier === 'FA') {
      if (enterOffseasonFirst) {
        if (p.category !== '국내') {
          p.rosterTier = '제외후보';
          detachDepartedPlayerFromClubInPlace(next, p, p.teamId);
        }
        continue;
      }
      // 외국인·아시아쿼터 계약 만료 선수는 국내 FA 스윕으로 재영입하지 않음 (외국인 4명 위반 방지)
      if (p.category !== '국내') {
        p.rosterTier = '제외후보';
        detachDepartedPlayerFromClubInPlace(next, p, p.teamId);
        continue;
      }
      // 웨이버 미영입 당해시즌 계약금지 대상은 자동 계약에서 제외
      const isWaiverBannedThisSeason = (next.unclaimedFreeAgents ?? []).some(
        (u) =>
          u.player.id === p.id &&
          (u.status === '당해시즌계약금지' || nextSeasonNum < u.eligibleSeason)
      );
      if (isWaiverBannedThisSeason) {
        continue;
      }
      // 저기량 고령 미계약 FA는 구단 비대화 방지를 위해 현역 은퇴 처리 (원소속 레전드 은퇴식·명예의 전당도 누락 없이 생성)
      if ((p.ability <= 55 && p.age >= 36) || (p.ability <= 48 && p.age >= 35) || p.age >= 43) {
        const faRetireClub = p.formerTeamId ?? p.teamId;
        p.rosterTier = '은퇴';
        detachDepartedPlayerFromClubInPlace(next, p, p.teamId);
        retiredPlayers.push(p);
        assignRetiredPlayerCareerInPlace(next, p, rng);
        inductPlayerToClubLegendsHofInPlace(next, p, false);
        if (
          faRetireClub === next.playerTeamId &&
          (p.serviceYears >= 7 || p.ability >= 74 || getPlayerClubTenureSeasons(p) >= 6) &&
          !(next.retirementCeremonies ?? []).some((c) => c.playerId === p.id)
        ) {
          retiredNames.push(`${p.name}(${p.age}세)`);
          next.retirementCeremonies = [
            buildRetirementCeremony(p, nextSeasonNum - 1),
            ...(next.retirementCeremonies ?? []),
          ];
        }
        continue;
      }
      const originTeam = p.formerTeamId ?? p.teamId;
      // 방출 후 새 팀을 못 찾은 선수 일부는 울산 웨일즈에서 재기 도전 (시즌 최대 4명)
      if (
        isReleasedPlayerBoundForUlsan(next, p) &&
        tryJoinReleasedPlayerToUlsanInPlace(next, p, originTeam)
      ) {
        detachDepartedPlayerFromClubInPlace(next, p, p.teamId);
        continue;
      }
      const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(next, p, originTeam);
      const aiCandidates = activeTeams.filter((t) => t !== next.playerTeamId);
      const countActiveClubRoster = (tid: TeamId): number =>
        Object.values(next.players).filter(
          (pl) =>
            pl.teamId === tid &&
            pl.rosterTier !== '은퇴' &&
            pl.rosterTier !== '해외이적' &&
            pl.rosterTier !== 'FA' &&
            pl.rosterTier !== '제외후보'
        ).length;
      const scoredClubs = aiCandidates
        .map((tid) => {
          const cap = computeSalaryCapSummary(next, tid);
          const room = cap.capBillion - cap.teamTop40PayrollBillion;
          const clubCount = countActiveClubRoster(tid);
          // 2027+ 하한 미달 구단은 적극 영입, 2년 연속 초과 구단 및 68명 정원 포화 구단은 영입 억제
          let score = room * 1.4 + (tid === originTeam ? 16 : 0) + rng.int(-6, 6);
          if (cap.floorEnabled && cap.underFloorBillion > 0) score += 24;
          if (cap.currentStreak >= 2 && cap.overCapBillion >= -4) score -= 35;
          if (clubCount >= 68) score -= 50 + (clubCount - 68) * 12;
          else if (clubCount >= 65) score -= 18;
          return { tid, score };
        })
        .sort((a, b) => b.score - a.score);
      // 김광훈·류현준·양현중·최진·오지훈 등 원클럽맨 상징 프랜차이즈 레전드는 타 구단 이적 없이 원소속팀 잔류 재계약
      // (사용자 구단이 재계약하지 않은 선수는 단장 승인 없이 되돌아오지 않고 타 구단과 계약)
      const destTeam = lifetimeRetention.isLifetimeAnchor && originTeam !== next.playerTeamId
        ? originTeam
        : scoredClubs[0]?.tid ?? activeTeams.find((t) => t !== next.playerTeamId) ?? originTeam;
      const stayedOriginal = destTeam === originTeam;
      p.previousAnnualSalary = p.contract.annualSalary;
      p.teamId = destTeam;
      p.formerTeamId = undefined;
      p.clubTenureSeasons = stayedOriginal ? getPlayerClubTenureSeasons(p) + 1 : 1;
      appendPlayerTeamHistoryInPlace(
        p,
        destTeam,
        nextSeasonNum,
        stayedOriginal ? 'FA 잔류' : 'FA 이적',
        {
          transferDate: `${nextSeasonNum}-01-15`,
          moveType: stayedOriginal ? 'FA 잔류' : 'FA 이적',
          fromTeamId: originTeam,
        }
      );
      markReleasedPlayerSignedInPlace(next, p.id, destTeam, `${KBO_TEAMS[destTeam].name} FA 계약`);
      const wasReleasedFa = Boolean(p.releasedAfter2026);
      p.releasedAfter2026 = undefined;
      p.releaseDate = undefined;
      p.releaseNote = undefined;
      if (Array.isArray(next.unclaimedFreeAgents)) {
        const ufa = next.unclaimedFreeAgents.find((u) => u.player.id === p.id && u.status !== '재계약완료');
        if (ufa) {
          ufa.status = '재계약완료';
          ufa.signedTeamId = destTeam;
          ufa.statusUpdatedDate = `${nextSeasonNum}-01-15`;
        }
      }
      if (!wasReleasedFa) {
        p.faQualificationCount = getPriorFaQualificationCount(p, nextSeasonNum) + 1;
      }
      if (destTeam === next.playerTeamId) {
        const advLimits = getKboFirstTeamRosterLimits(next);
        const my1st = Object.values(next.players).filter(
          (pl) => pl.teamId === destTeam && pl.rosterTier === '1군' && pl.id !== p.id
        );
        const can1st = p.ability >= 70 && my1st.length < advLimits.maxRegistered;
        p.rosterTier = can1st ? '1군' : '2군';
        p.gameDayActive =
          can1st && my1st.filter((pl) => pl.gameDayActive).length < advLimits.maxGameDayActive;
      } else {
        p.rosterTier = p.ability >= 70 ? '1군' : '2군';
        p.gameDayActive = p.rosterTier === '1군';
      }
      p.signedAsFaSeason = nextSeasonNum;
      ensurePlayerUniformNumberUniqueInPlace(next.players, p);
      const years = wasReleasedFa
        ? 1
        : p.age >= 37
          ? 1
          : p.age >= 35
            ? p.ability >= 78
              ? 2
              : 1
            : Math.min(3, getMaxRealisticFaYears(p.age, p.ability));
      const minSalAdv = getKboMinSalaryBillion(nextSeasonNum);
      const annual = wasReleasedFa
        ? Number(Math.max(minSalAdv, Math.min(0.8, (p.ability - 58) * 0.05 + minSalAdv)).toFixed(2))
        : Number(Math.max(1.5, (p.ability - 66) * 0.65).toFixed(1));
      const signingBonus = wasReleasedFa ? 0 : Number((annual * 0.8).toFixed(1));
      p.contract = {
        status: '확정',
        currency: 'KRW',
        years,
        yearsRemaining: years,
        annualSalary: annual,
        signingBonus,
        totalValue: Number((annual * years + signingBonus).toFixed(1)),
        startSeason: nextSeasonNum,
        endSeason: nextSeasonNum + years - 1,
        isFAEligible: false,
        faGrade: null,
        optionBonusPaidBillion: 0,
        note: `${nextSeasonNum} FA 계약 (${KBO_TEAMS[destTeam].shortName})`,
      };
      if (signingBonus > 0) {
        if (destTeam === next.playerTeamId) {
          if (next.finances.cashBalanceBillion !== null) {
            next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - signingBonus).toFixed(2));
            next.finances.krwCashPaidBillion = Number((next.finances.krwCashPaidBillion + signingBonus).toFixed(2));
            next.finances.signingBonusPaidBillion = Number(
              ((next.finances.signingBonusPaidBillion ?? 0) + signingBonus).toFixed(2)
            );
            next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + signingBonus).toFixed(2));
            if (next.finances.cashBalanceBillion < 0) {
              next.finances.cumulativeDeficitBillion = Number(
                Math.abs(next.finances.cashBalanceBillion).toFixed(2)
              );
              next.finances.spendingFrozenReason = `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
            }
          } else {
            next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + signingBonus).toFixed(2));
            next.finances.obligations.push({
              id: `ob-contract-bonus-fa-adv-${p.id}-${nextSeasonNum}`,
              label: `${p.name} 원클럽맨 FA 잔류 계약금`,
              currency: 'KRW',
              amount: signingBonus,
              paidAmount: 0,
            });
          }
        } else {
          adjustAiClubFinancesInPlace(next, destTeam, -signingBonus);
        }
      }
      reassignNonConflictingUniformNumber(next, p, destTeam);
      if (p.rosterTier === '1군') {
        if (p.role === '투수' && !next.teams[destTeam].rotationOrder.includes(p.id) && !next.teams[destTeam].bullpenOrder.includes(p.id)) {
          next.teams[destTeam].bullpenOrder.push(p.id);
        } else if (p.role === '타자' && !next.teams[destTeam].lineupOrder.includes(p.id) && !next.teams[destTeam].benchOrder.includes(p.id)) {
          next.teams[destTeam].benchOrder.push(p.id);
        }
      }
      if (originTeam === next.playerTeamId) {
        pushNews(next, {
          date: `${nextSeasonNum}-01-25`,
          category: '이적·계약',
          headline: stayedOriginal
            ? `[원클럽맨 FA 잔류] ${p.name}, ${KBO_TEAMS[destTeam].shortName}와 ${years}년 ${p.contract.totalValue}억 재계약`
            : `[FA 이적 확정] ${p.name}, ${KBO_TEAMS[destTeam].shortName}와 ${years}년 ${p.contract.totalValue}억 계약`,
          body: stayedOriginal
            ? `구단 상징 원클럽맨 ${p.name} 선수가 타 구단 이적 대신 ${KBO_TEAMS[destTeam].name}와 최종 재계약을 체결하며 잔류를 확정했습니다.`
            : `FA 자격으로 팀을 떠났던 ${p.name} 선수가 ${KBO_TEAMS[destTeam].name}와 최종 계약하며 이적을 확정했습니다.`,
          teamId: next.playerTeamId,
          isHighlight: true,
        });
      }
      continue;
    }

    if (isMilitaryServing(p.militaryStatus)) {
      // 군 복무 중 선수의 계약은 복무 기간 동안 동결 (제대 시 만료 상태 방치 방지)
      p.lastDemotedRound = undefined;
      p.pendingMeetingFollowUp = undefined;
      continue;
    }

    const pendingExt = p.contract.pendingExtension;
    if (pendingExt && pendingExt.startSeason <= nextSeasonNum) {
      // 시즌 중·계약 확정 상태에서 예약 체결한 차기 시즌 비FA 다년계약을 정식 발효
      if (p.contract.currency === 'KRW' && (p.contract.annualSalary ?? 0) > 0) {
        p.previousAnnualSalary = p.contract.annualSalary;
      }
      const extEndSeason = Math.max(
        pendingExt.endSeason,
        pendingExt.startSeason + Math.max(1, pendingExt.years) - 1
      );
      p.contract = {
        ...p.contract,
        status: '확정',
        currency: 'KRW',
        years: pendingExt.years,
        yearsRemaining: Math.max(1, extEndSeason - nextSeasonNum + 1),
        annualSalary: pendingExt.annualSalary,
        annualSalariesByYear: pendingExt.annualSalariesByYear,
        signingBonus: pendingExt.signingBonus ?? 0,
        totalValue: pendingExt.totalValue,
        startSeason: pendingExt.startSeason,
        endSeason: extEndSeason,
        isFAEligible: false,
        faGrade: null,
        optionType: pendingExt.optionType ?? '없음',
        optionYearSalary: pendingExt.optionYearSalary,
        optionBuyoutBillion: pendingExt.optionBuyoutBillion,
        incentiveTarget: pendingExt.incentiveTarget,
        incentiveConditionCode: pendingExt.incentiveConditionCode,
        incentiveTotalBillion: pendingExt.incentiveTotalBillion,
        incentiveBonusBillion: pendingExt.incentiveBonusBillion,
        incentivePaid: false,
        optionBonusPaidBillion: 0,
        note: pendingExt.note,
        pendingExtension: undefined,
      };
      p.salaryNegotiationStatus = '협상완료';
      p.demandedSalaryBillion = undefined;
      p.lastDemotedRound = undefined;
      p.pendingMeetingFollowUp = undefined;
      const faQualExt = computeFaQualification(next, p);
      p.contract.isFAEligible = faQualExt.isFaEligible;
      p.contract.faGrade = faQualExt.grade;
      continue;
    }

    const contractYears = Math.max(1, p.contract.years ?? 1);
    const effectiveEndSeason = Math.max(
      p.contract.endSeason ?? 0,
      typeof p.contract.startSeason === 'number' && p.contract.startSeason > 0
        ? p.contract.startSeason + contractYears - 1
        : 0,
      typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason > 0
        ? p.signedAsFaSeason + contractYears - 1
        : 0
    );
    if (p.contract.status === '확정' && effectiveEndSeason >= nextSeasonNum) {
      p.contract.endSeason = effectiveEndSeason;
      p.contract.yearsRemaining = Math.max(1, effectiveEndSeason - nextSeasonNum + 1);
      if (Array.isArray(p.contract.annualSalariesByYear) && p.contract.annualSalariesByYear.length > 0) {
        const elapsedIdx = Math.max(
          0,
          Math.min(
            p.contract.annualSalariesByYear.length - 1,
            nextSeasonNum - (p.contract.startSeason ?? nextSeasonNum)
          )
        );
        p.contract.annualSalary = p.contract.annualSalariesByYear[elapsedIdx];
      }
      p.salaryNegotiationStatus = '협상완료';
    } else if (p.contract.yearsRemaining > 1) {
      p.contract.yearsRemaining -= 1;
      if (p.contract.status === '확정') {
        p.salaryNegotiationStatus = '협상완료';
      }
    } else if (p.contract.status === '확정') {
      if (p.teamId !== next.playerTeamId && p.category === '국내') {
        p.previousAnnualSalary = p.contract.annualSalary;
        // AI 구단 국내 선수 1년 연봉 재계약 시 OVR·연차 기반 현실적 연봉 조정 (다시즌 샐러리캡 하한 붕괴 방지)
        if (p.contract.currency === 'KRW') {
          const minSal = getKboMinSalaryBillion(nextSeasonNum);
          const prevSal = Math.max(minSal, p.contract.annualSalary || minSal);
          const sy = Math.max(0, p.serviceYears);
          let targetSal = minSal;
          if (p.ability >= 88) targetSal = 17.5 + (p.ability - 88) * 1.9;
          else if (p.ability >= 84) targetSal = 11.8 + (p.ability - 84) * 1.4;
          else if (p.ability >= 80) targetSal = 7.4 + (p.ability - 80) * 1.1;
          else if (p.ability >= 73) targetSal = 3.6 + (p.ability - 73) * 0.54;
          else if (p.ability >= 65) targetSal = 1.5 + (p.ability - 65) * 0.26;
          else targetSal = minSal + Math.max(0, p.ability - 54) * 0.065;
          // 1군 연차 가중치 (저연차 신인 상한 제한 + 중견·베테랑 연차 보상 현실화)
          const syFactor = sy <= 1 ? 0.48 : sy === 2 ? 0.70 : sy === 3 ? 0.88 : sy <= 5 ? 1.05 : 1.20;
          const tierMult = p.rosterTier === '1군' ? 1.0 : 0.72;
          const desired = Math.max(minSal, targetSal * syFactor * tierMult);
          const blended = prevSal * 0.32 + desired * 0.68;
          const nextSal = Number(
            Math.max(minSal, Math.min(32.0, Math.max(prevSal * 0.84, Math.min(prevSal * 2.5 + 1.0, blended)))).toFixed(2)
          );
          p.contract.annualSalary = nextSal;
          p.contract.signingBonus = 0;
          p.contract.totalValue = nextSal;
        }
        p.contract.years = 1;
        p.contract.yearsRemaining = 1;
        p.contract.startSeason = nextSeasonNum;
        p.contract.endSeason = nextSeasonNum;
        p.contract.optionType = '없음';
        p.contract.optionYearSalary = undefined;
        p.contract.incentiveTarget = undefined;
        p.contract.incentiveTotalBillion = undefined;
        p.contract.incentiveBonusBillion = undefined;
        p.contract.incentivePaid = false;
        p.contract.optionBonusPaidBillion = 0;
        p.contract.pendingExtension = undefined;
      } else {
        p.previousAnnualSalary = p.contract.annualSalary;
        p.contract.yearsRemaining = 0;
        p.contract.status = '만료';
      }
    }
    // #25 & #26: Refresh FA eligibility & A/B/C grade automatically + reset cross-season stale demotion/follow-up markers
    p.lastDemotedRound = undefined;
    p.pendingMeetingFollowUp = undefined;
    const faQual = computeFaQualification(next, p);
    p.contract.isFAEligible = faQual.isFaEligible;
    p.contract.faGrade = faQual.grade;
  }

  // 6주 부상 대체 외국인 시즌 종료 자동 정산 (단기 대체 계약 만료 · 원소속 외국인 복귀)
  for (const tp of Object.values(next.players)) {
    if (tp.tempForeignReplacement) {
      const orig = next.players[tp.tempForeignReplacement.originalPlayerId];
      if (orig && orig.rehabReplacedByPlayerId === tp.id) {
        orig.rehabReplacedByPlayerId = null;
        if (orig.rosterTier === '대기') orig.rosterTier = '1군';
      }
      tp.tempForeignReplacement = null;
      tp.rosterTier = '제외후보';
      tp.gameDayActive = false;
      tp.contract.status = '만료';
      tp.contract.yearsRemaining = 0;
      detachDepartedPlayerFromClubInPlace(next, tp, tp.teamId);
    }
  }

  // 오프시즌 은퇴선수 진로 자동 관리(코치연수 수료·AI 코치 영입/승격/은퇴) 및 방출선수 근황 정리 (#5, #14, #15)
  processOffseasonRetiredCareersInPlace(next, rng);
  processOffseasonReleasedPlayersInPlace(next, rng);

  // #12, #23 Sangmu discharges (1.5yr) & mandatory military enlistments for age 26-27 unexempted domestic players + #31 HOF inductions
  const dischargedList = processSangmuDischarges(next, rng, `${nextSeasonNum}-03-02`);
  // 전역 복귀 직후 발효 도래한 예약 비FA 다년계약 잔여분 추가 정합화
  for (const liveDp of Object.values(next.players)) {
    if (isMilitaryServing(liveDp.militaryStatus)) continue;
    if (liveDp.rosterTier !== '1군' && liveDp.rosterTier !== '2군' && liveDp.rosterTier !== '육성') continue;
    const dpExt = liveDp.contract?.pendingExtension;
    if (dpExt && dpExt.startSeason <= nextSeasonNum) {
      const extEnd = Math.max(
        dpExt.endSeason,
        dpExt.startSeason + Math.max(1, dpExt.years) - 1
      );
      if (extEnd >= nextSeasonNum) {
        if (liveDp.contract.currency === 'KRW' && (liveDp.contract.annualSalary ?? 0) > 0) {
          liveDp.previousAnnualSalary = liveDp.contract.annualSalary;
        }
        liveDp.contract = {
          ...liveDp.contract,
          status: '확정',
          currency: 'KRW',
          years: dpExt.years,
          yearsRemaining: Math.max(1, extEnd - nextSeasonNum + 1),
          annualSalary: dpExt.annualSalary,
          signingBonus: dpExt.signingBonus ?? 0,
          totalValue: dpExt.totalValue,
          startSeason: dpExt.startSeason,
          endSeason: extEnd,
          isFAEligible: false,
          faGrade: null,
          optionType: '없음',
          optionYearSalary: undefined,
          incentiveTarget: dpExt.incentiveTarget,
          incentiveTotalBillion: dpExt.incentiveTotalBillion,
          incentiveBonusBillion: dpExt.incentiveBonusBillion,
          incentivePaid: false,
          optionBonusPaidBillion: 0,
          note: dpExt.note,
          pendingExtension: undefined,
        };
        liveDp.salaryNegotiationStatus = '협상완료';
        liveDp.demandedSalaryBillion = undefined;
        const faQualDp = computeFaQualification(next, liveDp);
        liveDp.contract.isFAEligible = faQualDp.isFaEligible;
        liveDp.contract.faGrade = faQualDp.grade;
      } else {
        liveDp.contract.pendingExtension = undefined;
      }
    }
  }
  // 재정 초기화·연차 가산 완료 후 잔여 웨이버 정산 (enterOffseasonFirst에서는 1월 5일 기준으로 정산하며 미클레임 FA AI 조기 영입은 개막 시점으로 보류)
  if ((next.waiverPool?.length ?? 0) > 0) {
    processWaiverLifecycleInPlace(
      next,
      enterOffseasonFirst ? `${nextSeasonNum}-01-05` : `${nextSeasonNum}-03-01`,
      rng,
      {
        extraRetiredByTeam: (tid) => getTeamRetiredNumbers(next, tid),
        allowAiNewReleases: false,
        skipAiUnclaimedSignings: enterOffseasonFirst,
      }
    );
  }
  processMandatorySangmuEnlistments(next, rng, `${nextSeasonNum}-03-05`, sangmuScreeningById);
  // 상무/현역 입대·은퇴 반영 이후 최종 AI 구단 샐러리캡 하한(Floor) 자동 준수 보정 (2027~ 다시즌 하한 붕괴 방지)
  enforceAiClubSalaryCapFloorsInPlace(next, nextSeasonNum);
  deduplicateAllTeamsUniformNumbersInPlace(next.players, buildExtraRetiredUniformMap(next));
  inductRetiredLegendsToHof(next, retiredPlayers);
  ensureDeepFranchiseState(next);

  // League-wide Retirement -> New Coach Debuts & Existing Coach -> Manager Promotions
  if (!Array.isArray(next.faCoaches)) {
    next.faCoaches = getAvailableFaCoaches(next).map((c) => ({ ...c }));
  }
  const existingCoachNames = new Set<string>([
    ...next.faCoaches.map((c) => c.name),
    ...activeTeams.flatMap((tid) => (next.coaches[tid] ?? []).map((c) => c.name)),
  ]);

  // (A) Notable retired real players become FA Pitching/Hitting Coaches
  const newCoachDebuts: string[] = [];
  const coachEligibleRetirees = [...retiredPlayers]
    .filter((p) => p.category === '국내' && !existingCoachNames.has(p.name))
    .sort((a, b) => b.ability + b.serviceYears - (a.ability + a.serviceYears));

  for (const rp of coachEligibleRetirees) {
    const isNotable = rp.ability >= 66 || rp.serviceYears >= 9;
    // 그해 은퇴자 중 최고참·최고 기량 1명은 (6년차+ 또는 OVR 60+) 지도자로 새 출발 (은퇴 감소 후에도 코치 데뷔 흐름 유지)
    const mustPickFirst = newCoachDebuts.length === 0 && (isNotable || rp.serviceYears >= 6 || rp.ability >= 60);
    if (!mustPickFirst && (!isNotable || newCoachDebuts.length >= 5 || rng.next() > 0.65)) {
      continue;
    }
    const coachRole: Coach['role'] =
      rp.role === '투수' ? '투수코치' : rp.position === 'C' ? '배터리코치' : rng.next() < 0.35 ? '수비코치' : '타격코치';
    const coachAbility = Math.max(73, Math.min(84, Math.round(70 + (rp.ability - 60) * 0.45 + (rp.serviceYears >= 12 ? 3 : 0))));
    const newCoach: Coach = {
      id: `coach-ret-${nextSeasonNum}-${rp.id}`,
      teamId: 'FA',
      role: coachRole,
      name: rp.name,
      nationality: rp.nationality ?? '한국',
      isVirtual: false,
      ability: coachAbility,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.3,
      totalBillion: 3.1,
      confirmed: false,
      isIncumbent: false,
      careerNote: `전 ${KBO_TEAMS[rp.teamId].shortName} ${rp.position} 은퇴 → ${nextSeasonNum}시즌 ${coachRole} 데뷔`,
      roleSummary: COACH_ROLE_METADATA[coachRole].duties,
      tacticalStyle: rp.role === '투수' ? '투수전·불펜운용' : '빅볼·공격야구',
      devSpecialty: rp.role === '투수' ? '제구·변화구' : '컨택·선구안',
      tacticalRating: Math.min(90, coachAbility + 1),
      developmentRating: Math.min(92, coachAbility + 3),
      subRatings: buildCoachSubRatings(coachRole, coachAbility, rp.name),
    };
    next.faCoaches.unshift(newCoach);
    existingCoachNames.add(rp.name);
    newCoachDebuts.push(`${rp.name}(${coachRole})`);
  }

  if (retiredPlayers.length > 0) {
    const retiredListPreview = retiredPlayers
      .slice(0, 6)
      .map((p) => `${p.name}(${KBO_TEAMS[p.teamId].shortName})`)
      .join(', ');
    pushNews(next, {
      date: `${next.season}-02-20`,
      category: '이적·계약',
      headline: `[은퇴 · 지도자 새 출발] KBO 베테랑 ${retiredPlayers.length}명 현역 은퇴${newCoachDebuts.length > 0 ? ` · ${newCoachDebuts[0]} 등 코치 데뷔` : ''}`,
      body: `${retiredListPreview}${retiredPlayers.length > 6 ? ` 외 ${retiredPlayers.length - 6}명` : ''}이 현역 유니폼을 벗었습니다.${newCoachDebuts.length > 0 ? ` 이 중 ${newCoachDebuts.join(', ')}이(가) FA 지도자 시장에 새 코치로 합류했습니다.` : ''}`,
      teamId: next.playerTeamId,
      isHighlight: true,
    });
  }

  // (B) High-ability Pitching/Hitting Coaches promoted to Manager ('감독')
  const promotedManagers: string[] = [];
  const promotableFaCoaches = next.faCoaches
    .filter((c) => isFieldPromotableCoachRole(c.role) && c.ability >= 78)
    .sort((a, b) => b.ability - a.ability);

  const promotableClubCoaches: { teamId: TeamId; coach: Coach }[] = [];
  for (const tid of activeTeams) {
    if (tid === next.playerTeamId) continue; // never strip player's active staff involuntarily
    for (const c of next.coaches[tid] ?? []) {
      if (isFieldPromotableCoachRole(c.role) && c.ability >= 79) {
        promotableClubCoaches.push({ teamId: tid, coach: c });
      }
    }
  }
  promotableClubCoaches.sort((a, b) => b.coach.ability - a.coach.ability);

  // Promote 1 top FA coach to FA Manager so user can hire newly promoted managers
  const topFaCandidate = promotableFaCoaches[0];
  if (topFaCandidate) {
    const prevRole = topFaCandidate.role;
    topFaCandidate.role = '감독';
    topFaCandidate.ability = Math.min(89, topFaCandidate.ability + 2);
    topFaCandidate.contractYears = 3;
    topFaCandidate.annualSalaryBillion = 3.5;
    topFaCandidate.signingBonusBillion = 1.0;
    topFaCandidate.totalBillion = 11.5;
    topFaCandidate.tacticalRating = Math.min(93, (topFaCandidate.tacticalRating ?? topFaCandidate.ability) + 2);
    topFaCandidate.roleSummary = COACH_ROLE_METADATA['감독'].duties;
    topFaCandidate.subRatings = buildCoachSubRatings('감독', topFaCandidate.ability, topFaCandidate.name);
    topFaCandidate.careerNote = `전 ${prevRole} → ${nextSeasonNum}시즌 감독 승격 (FA 감독 후보)`;
    promotedManagers.push(`${topFaCandidate.name}(FA 감독 승격)`);
  }

  // Optionally promote 1 top AI club coach to lead a struggling AI club (bottom 3 in reverse order)
  const targetClubId = reverseOrder.find((tid) => tid !== next.playerTeamId);
  const topClubCand = promotableClubCoaches.find((x) => x.teamId !== targetClubId);
  if (targetClubId && topClubCand) {
    const targetStaff = next.coaches[targetClubId] ?? [];
    const oldMgrIdx = targetStaff.findIndex((c) => c.role === '감독');
    const oldMgr = oldMgrIdx >= 0 ? targetStaff[oldMgrIdx] : null;
    if (oldMgr && oldMgr.ability <= 81) {
      const originStaff = next.coaches[topClubCand.teamId] ?? [];
      const prevRole = topClubCand.coach.role;
      // Remove from origin club & replace origin slot from FA pool if available
      next.coaches[topClubCand.teamId] = originStaff.filter((c) => c.id !== topClubCand.coach.id);
      const replacementCoach = next.faCoaches.find((c) => c.role === prevRole);
      if (replacementCoach) {
        next.faCoaches = next.faCoaches.filter((c) => c.id !== replacementCoach.id);
        next.coaches[topClubCand.teamId].push({
          ...replacementCoach,
          teamId: topClubCand.teamId,
          confirmed: true,
        });
      } else {
        next.coaches[topClubCand.teamId].push({
          ...topClubCand.coach,
          id: `coach-fill-${nextSeasonNum}-${topClubCand.teamId}`,
          ability: Math.max(74, topClubCand.coach.ability - 3),
          name: `${topClubCand.coach.name} 후임`,
          careerNote: `${KBO_TEAMS[topClubCand.teamId].shortName} ${prevRole} 승격 보직`,
        });
      }

      // Move outgoing manager to FA market (deduplicated by id/name)
      if (!next.faCoaches.some((c) => c.id === oldMgr.id || c.name === oldMgr.name)) {
        next.faCoaches.push({
          ...oldMgr,
          teamId: 'FA',
          confirmed: false,
          isIncumbent: false,
          careerNote: `FA · 전 ${KBO_TEAMS[targetClubId].shortName} 감독`,
        });
      }

      // Install promoted coach as new manager of targetClubId
      const promotedMgr: Coach = {
        ...topClubCand.coach,
        teamId: targetClubId,
        role: '감독',
        ability: Math.min(89, topClubCand.coach.ability + 2),
        contractYears: 3,
        annualSalaryBillion: 3.5,
        signingBonusBillion: 1.0,
        totalBillion: 11.5,
        confirmed: true,
        isIncumbent: false,
        careerNote: `전 ${KBO_TEAMS[topClubCand.teamId].shortName} ${prevRole} → ${nextSeasonNum}시즌 ${KBO_TEAMS[targetClubId].shortName} 감독 승격`,
      };
      targetStaff[oldMgrIdx] = promotedMgr;
      promotedManagers.push(`${promotedMgr.name}(${KBO_TEAMS[targetClubId].shortName} 감독 취임)`);
    }
  }

  if (promotedManagers.length > 0) {
    pushNews(next, {
      date: `${next.season}-02-24`,
      category: '이적·계약',
      headline: `[감독 승격] ${promotedManagers.join(', ')} — 새 사령탑 세대교체`,
      body: `우수 코치진이 ${nextSeasonNum}시즌을 맞아 감독으로 승격했습니다. 감독·코치 관리 탭의 FA 지도자 시장에서 새로 승격된 감독과 은퇴 출신 신임 코치를 영입할 수 있습니다.`,
      teamId: next.playerTeamId,
      isHighlight: true,
    });
    next.transactionLogs.unshift({
      id: `tx-coach-promo-${nextSeasonNum}`,
      date: `${next.season}-02-24`,
      type: '계약',
      teamId: next.playerTeamId,
      summary: `오프시즌 지도자 이동: ${[...newCoachDebuts, ...promotedManagers].join(' · ')}`,
    });
  }

  // 코치 계약 1년 경과 · AI 구단 코치 교체 · 새 지도자 시장 합류
  processCoachMarketOffseasonInPlace(next, rng, reverseOrder);
  if (!enterOffseasonFirst) extendUnresolvedCoachContractsInPlace(next);

  // 새 시즌 개막 전 공석 코칭 보직(시즌 중 감독대행 내부 승격으로 빈 수석코치 등)을 중복 없는 FA·신임 코치로 보충
  const leagueCoachNames = new Set<string>(
    activeTeams.flatMap((t) => (next.coaches[t] ?? []).map((c) => c.name))
  );
  for (const tid of activeTeams) {
    if (!next.coaches[tid]) next.coaches[tid] = [];
    for (const role of COACH_ROLES) {
      if (next.coaches[tid].some((c) => c.role === role)) continue;
      const faPool: Coach[] = next.faCoaches ?? [];
      const faMatch: Coach | undefined =
        faPool.find((c) => c.role === role && !leagueCoachNames.has(c.name)) ??
        (role === '트레이닝코치'
          ? undefined
          : faPool.find((c) => isFieldPromotableCoachRole(c.role) && !leagueCoachNames.has(c.name)));
      if (faMatch) {
        next.faCoaches = faPool.filter((c) => c.id !== faMatch.id);
        const hired: Coach = {
          ...faMatch,
          teamId: tid,
          role,
          confirmed: true,
          isIncumbent: false,
          isActingManager: false,
          roleSummary: COACH_ROLE_METADATA[role]?.duties ?? faMatch.roleSummary,
          subRatings: buildCoachSubRatings(role, faMatch.ability, faMatch.name),
          careerNote:
            role === '감독' && (faMatch.careerNote ?? '').includes('감독 승격')
              ? `${faMatch.careerNote} → ${KBO_TEAMS[tid].shortName} 감독 선임`
              : `${nextSeasonNum}시즌 ${KBO_TEAMS[tid].shortName} ${role} 선임`,
        };
        next.coaches[tid].push(hired);
        leagueCoachNames.add(hired.name);
      } else {
        const fillName = `${KBO_TEAMS[tid].shortName} ${role} 신임`;
        const ability = 74;
        const hired: Coach = {
          id: `coach-fill-${nextSeasonNum}-${tid}-${role}`,
          teamId: tid,
          role,
          name: fillName,
          ability,
          contractYears: 2,
          annualSalaryBillion: role === '감독' ? 3.0 : EXTENDED_COACH_ROLES.includes(role) ? 0.6 : 1.0,
          signingBonusBillion: role === '감독' ? 0.5 : EXTENDED_COACH_ROLES.includes(role) ? 0.1 : 0.2,
          totalBillion: role === '감독' ? 6.5 : EXTENDED_COACH_ROLES.includes(role) ? 1.3 : 2.2,
          confirmed: true,
          isIncumbent: false,
          isActingManager: false,
          nationality: '한국',
          roleSummary: COACH_ROLE_METADATA[role]?.duties ?? '',
          subRatings: buildCoachSubRatings(role, ability, fillName),
          careerNote: `${nextSeasonNum}시즌 ${KBO_TEAMS[tid].shortName} 내부 승격 선임`,
        };
        next.coaches[tid].push(hired);
        leagueCoachNames.add(hired.name);
      }
    }
  }

  // Deduplicate FA coaches list to prevent multi-season duplicate accumulation
  if (Array.isArray(next.faCoaches) && next.faCoaches.length > 0) {
    const seenCoachKeys = new Set<string>();
    next.faCoaches = next.faCoaches.filter((c) => {
      const key = `${c.id}::${c.name}`;
      if (seenCoachKeys.has(key)) return false;
      seenCoachKeys.add(key);
      return true;
    });
  }

  // AI 9개 구단 새 시즌 개막 외국인(정확히 3명)·아시아쿼터(정확히 1명) 평가·교체 및 정원 정합성 보정
  // (enterOffseasonFirst 모드에서는 오프시즌 단장실 종료 후 개막 승인 시점에 실행)
  if (!enterOffseasonFirst) {
    processAiClubsOffseasonForeignDecisionsInPlace(next, rng, {
      nextSeasonNum,
      dateStr: `${nextSeasonNum}-01-25`,
    });
    reconcileAiForeignSlotsInPlace(next, rng, nextSeasonNum, `${nextSeasonNum}-03-10`);
  }

  // Ensure every team starts the new season with a complete 9-man lineup, 5-man rotation, and healthy bullpen (deduplicated)
  const fallbackHitterPositions: Position[] = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
  const minSalForRepl = getKboMinSalaryBillion(nextSeasonNum);
  for (const tid of activeTeams) {
    const t = next.teams[tid];
    if (!t) continue;
    t.nextStarterIdx = 0;

    // Deduplicate existing roster order arrays & remove retired/invalid player IDs
    const isPlayableOnTeam = (id: string, expectedRole?: '타자' | '투수') => {
      const pl = next.players[id];
      if (!pl || pl.teamId !== tid) return false;
      if (expectedRole && pl.role !== expectedRole && !isTwoWayAutoDual(pl)) return false;
      if (
        pl.rosterTier === '은퇴' ||
        pl.rosterTier === '해외이적' ||
        pl.rosterTier === 'FA' ||
        pl.rosterTier === '제외후보'
      ) {
        return false;
      }
      return !isMilitaryServing(pl.militaryStatus);
    };

    t.lineupOrder = Array.from(new Set(t.lineupOrder)).filter((id) => isPlayableOnTeam(id, '타자')).slice(0, 9);
    t.benchOrder = Array.from(new Set(t.benchOrder)).filter(
      (id) => isPlayableOnTeam(id, '타자') && !t.lineupOrder.includes(id)
    );
    t.rotationOrder = Array.from(new Set(t.rotationOrder)).filter((id) => isPlayableOnTeam(id, '투수')).slice(0, 6);
    t.bullpenOrder = Array.from(new Set(t.bullpenOrder)).filter(
      (id) => isPlayableOnTeam(id, '투수') && !t.rotationOrder.includes(id)
    );

    let replHitterIdx = 1;
    while (t.lineupOrder.length < 9) {
      const regularCand = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === tid &&
            p.role === '타자' &&
            p.rosterTier !== '은퇴' &&
            p.rosterTier !== '해외이적' &&
            p.rosterTier !== 'FA' &&
            p.rosterTier !== '제외후보' &&
            p.rosterTier !== '육성' &&
            !isMilitaryServing(p.militaryStatus) &&
            !t.lineupOrder.includes(p.id)
        )
        .sort((a, b) => b.ability - a.ability)[0];

      const devFallback =
        regularCand ??
        Object.values(next.players)
          .filter(
            (p) =>
              p.teamId === tid &&
              p.role === '타자' &&
              p.rosterTier === '육성' &&
              !isMilitaryServing(p.militaryStatus) &&
              !t.lineupOrder.includes(p.id)
          )
          .sort((a, b) => b.ability - a.ability)[0];

      const faFallback =
        devFallback ??
        (enterOffseasonFirst
          ? undefined
          : Object.values(next.players)
              .filter(
                (p) =>
                  p.role === '타자' &&
                  p.rosterTier === 'FA' &&
                  p.category === '국내' &&
                  !(tid === next.playerTeamId && (p.formerTeamId ?? p.teamId) === tid) &&
                  !t.lineupOrder.includes(p.id) &&
                  !(next.unclaimedFreeAgents ?? []).some(
                    (u) =>
                      u.player.id === p.id &&
                      (u.status === '당해시즌계약금지' || nextSeasonNum < u.eligibleSeason)
                  ) &&
                  !isLifetimeOneClubFaRetentionPlayer(next, p, p.formerTeamId ?? p.teamId).isLifetimeAnchor
              )
              .sort((a, b) => b.ability - a.ability)[0]);

      let candidate = faFallback;
      if (!candidate) {
        // 다년제 커리어(10시즌+) 노쇠화/은퇴 누적 시 구단 로스터 붕괴 방지용 신인/육성 긴급 콜업 보충
        const usedPos = new Set(t.lineupOrder.map((id) => t.lineupPositions[id] ?? next.players[id]?.position));
        const pos = fallbackHitterPositions.find((hp) => !usedPos.has(hp)) ?? 'RF';
        const replId = `auto_repl_h_${nextSeasonNum}_${tid}_${replHitterIdx++}`;
        const createdHitter: Player = {
          id: replId,
          name: `${KBO_TEAMS[tid].shortName}유망타자${nextSeasonNum % 100}${replHitterIdx}`,
          teamId: tid,
          category: '국내',
          role: '타자',
          position: pos,
          rosterTier: '1군',
          gameDayActive: true,
          age: 20,
          birthDate: `${nextSeasonNum - 20}-05-12`,
          serviceYears: 1,
          clubTenureSeasons: 1,
          ability: 67,
          potential: 75,
          abilityStatus: '확정',
          form: 0,
          fatigue: 0,
          lastPitchedRound: -5,
          consecutiveAppearances: 0,
          seasonRatingDelta: 0,
          lastEvaluatedAtTeamGames: 0,
          morale: '보통',
          dissatisfaction: 10,
          injury: null,
          rehabGamesLeft: 0,
          militaryStatus: '미필',
          trainingFocus: '타격',
          contract: {
            status: '확정',
            currency: 'KRW',
            years: 1,
            yearsRemaining: 1,
            annualSalary: minSalForRepl,
            signingBonus: 0,
            totalValue: minSalForRepl,
            startSeason: nextSeasonNum,
            endSeason: nextSeasonNum,
            isFAEligible: false,
            faGrade: null,
            note: `${nextSeasonNum}시즌 육성군 정식 콜업`,
          },
          stats: emptyBatterStats(false),
          postseasonStats: emptyBatterStats(false),
          futuresStats: emptyFuturesStats(),
        };
        ensurePlayerOotpRatingsInPlace(createdHitter);
        next.players[replId] = createdHitter;
        candidate = createdHitter;
      }
      const prevCandTeam = candidate.teamId;
      candidate.teamId = tid;
      candidate.formerTeamId = undefined;
      if (prevCandTeam !== tid) {
        candidate.clubTenureSeasons = 1;
        candidate.acquiredSeason = nextSeasonNum;
        appendPlayerTeamHistoryInPlace(
          candidate,
          tid,
          nextSeasonNum,
          `${nextSeasonNum} FA 보강 영입`,
          {
            transferDate: `${nextSeasonNum}-02-01`,
            moveType: 'FA 이적',
            fromTeamId: prevCandTeam,
          }
        );
      }
      candidate.rosterTier = '1군';
      candidate.gameDayActive = true;
      if (candidate.contract.yearsRemaining <= 0) {
        const renewSal = Number(Math.max(minSalForRepl, candidate.contract.annualSalary || minSalForRepl).toFixed(2));
        candidate.contract.years = 1;
        candidate.contract.yearsRemaining = 1;
        candidate.contract.annualSalary = renewSal;
        candidate.contract.signingBonus = 0;
        candidate.contract.totalValue = renewSal;
        candidate.contract.startSeason = nextSeasonNum;
        candidate.contract.endSeason = nextSeasonNum;
        candidate.contract.status = '확정';
      }
      t.lineupOrder.push(candidate.id);
      t.benchOrder = t.benchOrder.filter((id) => id !== candidate.id);
      t.lineupPositions[candidate.id] = candidate.position;
    }
    reconcileTeamLineupPositionsInPlace(next, tid);

    const isNaturalSpForSeason = (p: Player): boolean =>
      p.position === 'SP' || (Boolean(p.isTwoWay) && p.twoWaySecondaryPosition === 'SP');

    // AI 구단은 새 시즌 진입 시 로테이션에 임시 편입돼 있던 순수 불펜(RP/CL)을 먼저 불펜으로 복귀
    if (tid !== next.playerTeamId) {
      const keptRot: string[] = [];
      for (const rid of t.rotationOrder) {
        const rp = next.players[rid];
        if (!rp) continue;
        if (isNaturalSpForSeason(rp)) {
          keptRot.push(rid);
        } else {
          rp.pitchRole = rp.position === 'CL' ? '마무리' : '중간계투';
          if (!t.bullpenOrder.includes(rid)) t.bullpenOrder.push(rid);
        }
      }
      t.rotationOrder = keptRot;
    }

    const scoreStarterCandidate = (p: Player): number => {
      const spBonus = isNaturalSpForSeason(p) ? 1000 : 0;
      const bullpenPenalty =
        p.position === 'CL' || p.pitchRole === '마무리' || p.pitchRole === '셋업맨'
          ? -120
          : p.pitchRole === '필승조'
            ? -60
            : 0;
      const stamina = p.ootpRatings?.pitching?.stamina ?? p.v18Ratings?.pitching?.stamina_proxy ?? 50;
      return spBonus + p.ability + stamina * 0.25 + bullpenPenalty;
    };

    let replPitcherIdx = 1;
    while (t.rotationOrder.length < 5) {
      const regularCand = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === tid &&
            p.role === '투수' &&
            p.rosterTier !== '은퇴' &&
            p.rosterTier !== '해외이적' &&
            p.rosterTier !== 'FA' &&
            p.rosterTier !== '제외후보' &&
            p.rosterTier !== '육성' &&
            !isMilitaryServing(p.militaryStatus) &&
            !t.rotationOrder.includes(p.id)
        )
        .sort((a, b) => scoreStarterCandidate(b) - scoreStarterCandidate(a))[0];

      const devFallback =
        regularCand && isNaturalSpForSeason(regularCand)
          ? regularCand
          : Object.values(next.players)
              .filter(
                (p) =>
                  p.teamId === tid &&
                  p.role === '투수' &&
                  p.rosterTier === '육성' &&
                  isNaturalSpForSeason(p) &&
                  !isMilitaryServing(p.militaryStatus) &&
                  !t.rotationOrder.includes(p.id)
              )
              .sort((a, b) => b.ability - a.ability)[0] ?? regularCand;

      const faFallback =
        devFallback && isNaturalSpForSeason(devFallback)
          ? devFallback
          : (enterOffseasonFirst
              ? undefined
              : Object.values(next.players)
                  .filter(
                    (p) =>
                      p.role === '투수' &&
                      p.rosterTier === 'FA' &&
                      p.category === '국내' &&
                      isNaturalSpForSeason(p) &&
                      !(tid === next.playerTeamId && (p.formerTeamId ?? p.teamId) === tid) &&
                      !t.rotationOrder.includes(p.id) &&
                      !(next.unclaimedFreeAgents ?? []).some(
                        (u) =>
                          u.player.id === p.id &&
                          (u.status === '당해시즌계약금지' || nextSeasonNum < u.eligibleSeason)
                      ) &&
                      !isLifetimeOneClubFaRetentionPlayer(next, p, p.formerTeamId ?? p.teamId).isLifetimeAnchor
                  )
                  .sort((a, b) => b.ability - a.ability)[0]) ?? devFallback;

      let candidate = faFallback;
      if (!candidate) {
        const replId = `auto_repl_p_${nextSeasonNum}_${tid}_${replPitcherIdx++}`;
        const createdPitcher: Player = {
          id: replId,
          name: `${KBO_TEAMS[tid].shortName}유망투수${nextSeasonNum % 100}${replPitcherIdx}`,
          teamId: tid,
          category: '국내',
          role: '투수',
          position: 'SP',
          pitchRole: '선발',
          rosterTier: '1군',
          gameDayActive: true,
          age: 20,
          birthDate: `${nextSeasonNum - 20}-04-18`,
          serviceYears: 1,
          clubTenureSeasons: 1,
          ability: 67,
          potential: 75,
          abilityStatus: '확정',
          form: 0,
          fatigue: 0,
          lastPitchedRound: -5,
          consecutiveAppearances: 0,
          seasonRatingDelta: 0,
          lastEvaluatedAtTeamGames: 0,
          morale: '보통',
          dissatisfaction: 10,
          injury: null,
          rehabGamesLeft: 0,
          militaryStatus: '미필',
          trainingFocus: '제구',
          contract: {
            status: '확정',
            currency: 'KRW',
            years: 1,
            yearsRemaining: 1,
            annualSalary: minSalForRepl,
            signingBonus: 0,
            totalValue: minSalForRepl,
            startSeason: nextSeasonNum,
            endSeason: nextSeasonNum,
            isFAEligible: false,
            faGrade: null,
            note: `${nextSeasonNum}시즌 육성군 정식 콜업`,
          },
          stats: emptyPitcherStats(false),
          postseasonStats: emptyPitcherStats(false),
          futuresStats: emptyFuturesStats(),
        };
        ensurePlayerOotpRatingsInPlace(createdPitcher);
        next.players[replId] = createdPitcher;
        candidate = createdPitcher;
      }
      const prevCandTeam = candidate.teamId;
      candidate.teamId = tid;
      candidate.formerTeamId = undefined;
      if (prevCandTeam !== tid) {
        candidate.clubTenureSeasons = 1;
        candidate.acquiredSeason = nextSeasonNum;
        appendPlayerTeamHistoryInPlace(
          candidate,
          tid,
          nextSeasonNum,
          `${nextSeasonNum} FA 보강 영입`,
          {
            transferDate: `${nextSeasonNum}-02-01`,
            moveType: 'FA 이적',
            fromTeamId: prevCandTeam,
          }
        );
      }
      candidate.rosterTier = '1군';
      candidate.gameDayActive = true;
      candidate.pitchRole = '선발';
      if (candidate.contract.yearsRemaining <= 0) {
        const renewSal = Number(Math.max(minSalForRepl, candidate.contract.annualSalary || minSalForRepl).toFixed(2));
        candidate.contract.years = 1;
        candidate.contract.yearsRemaining = 1;
        candidate.contract.annualSalary = renewSal;
        candidate.contract.signingBonus = 0;
        candidate.contract.totalValue = renewSal;
        candidate.contract.startSeason = nextSeasonNum;
        candidate.contract.endSeason = nextSeasonNum;
        candidate.contract.status = '확정';
      }
      t.rotationOrder.push(candidate.id);
      t.bullpenOrder = t.bullpenOrder.filter((id) => id !== candidate.id);
    }

    // Ensure at least 4 bullpen pitchers on 1군 so multi-season simulations never run out of relievers
    while (t.bullpenOrder.length < 4) {
      const bpCand = Object.values(next.players)
        .filter(
          (p) =>
            p.teamId === tid &&
            p.role === '투수' &&
            p.rosterTier !== '은퇴' &&
            p.rosterTier !== '해외이적' &&
            p.rosterTier !== 'FA' &&
            p.rosterTier !== '제외후보' &&
            !isMilitaryServing(p.militaryStatus) &&
            !t.rotationOrder.includes(p.id) &&
            !t.bullpenOrder.includes(p.id)
        )
        .sort((a, b) => b.ability - a.ability)[0];
      if (!bpCand) break;
      bpCand.rosterTier = '1군';
      bpCand.gameDayActive = true;
      if (bpCand.pitchRole === '선발') bpCand.pitchRole = '중간계투';
      t.bullpenOrder.push(bpCand.id);
    }

    // AI 구단 개막전 KBO 공식 1군 등록 30명(타자 15 / 투수 15 · 출장 28명) 및 불펜 보직 자동 정비
    if (tid !== next.playerTeamId) {
      assignTeamBullpenRolesInPlace(next, tid, { forceReassign: false });
      const openingCap = KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT;
      const getActiveFirst = () =>
        Object.values(next.players).filter(
          (p) =>
            p.teamId === tid &&
            p.rosterTier === '1군' &&
            !isMilitaryServing(p.militaryStatus)
        );

      // 1) 개막 30명 초과분 자동 2군 말소 (주전 9인·5선발·마무리·셋업맨·외국인 보호)
      let trimGuard = 0;
      while (trimGuard < 24) {
        trimGuard++;
        const act = getActiveFirst();
        if (act.length <= openingCap) break;
        const actBat = act.filter((p) => p.role === '타자');
        const actPit = act.filter((p) => p.role === '투수');
        const preferPitcher = actPit.length > 15 || (actBat.length <= 14 && actPit.length > 11);
        const protectedIds = new Set<string>([...t.lineupOrder, ...t.rotationOrder]);
        // 1군 백업 포수(최소 2포수 체제) 보호
        const firstCatchers = actBat
          .filter((p) => p.position === 'C')
          .sort((a, b) => b.ability - a.ability);
        if (firstCatchers.length <= 2) {
          for (const fc of firstCatchers) protectedIds.add(fc.id);
        } else {
          protectedIds.add(firstCatchers[0].id);
          protectedIds.add(firstCatchers[1].id);
        }
        const pickDemote = (pool: Player[]) =>
          pool
            .filter(
              (p) =>
                !protectedIds.has(p.id) &&
                p.pitchRole !== '마무리' &&
                p.pitchRole !== '셋업맨'
            )
            .sort((a, b) => {
              const forPenA = a.category !== '국내' ? 20 : 0;
              const forPenB = b.category !== '국내' ? 20 : 0;
              return a.ability + forPenA - (b.ability + forPenB);
            })[0];
        const demote =
          (preferPitcher ? pickDemote(actPit) : pickDemote(actBat)) ??
          (preferPitcher ? pickDemote(actBat) : pickDemote(actPit));
        if (!demote) break;
        demote.rosterTier = '2군';
        demote.gameDayActive = false;
        t.benchOrder = t.benchOrder.filter((id) => id !== demote.id);
        t.bullpenOrder = t.bullpenOrder.filter((id) => id !== demote.id);
      }

      // 2) 개막 30명 미만일 경우 건강한 2군 상위 선수 콜업 (15타자/15투수 균형)
      let fillGuard = 0;
      while (fillGuard < 15) {
        fillGuard++;
        const act = getActiveFirst();
        if (act.length >= openingCap) break;
        const actPit = act.filter((p) => p.role === '투수').length;
        const wantRole: '투수' | '타자' = actPit < 15 ? '투수' : '타자';
        const callup =
          Object.values(next.players)
            .filter(
              (p) =>
                p.teamId === tid &&
                p.rosterTier === '2군' &&
                p.role === wantRole &&
                !isMilitaryServing(p.militaryStatus)
            )
            .sort((a, b) => b.ability - a.ability)[0] ??
          Object.values(next.players)
            .filter(
              (p) =>
                p.teamId === tid &&
                p.rosterTier === '2군' &&
                !isMilitaryServing(p.militaryStatus)
            )
            .sort((a, b) => b.ability - a.ability)[0];
        if (!callup) break;
        callup.rosterTier = '1군';
        callup.gameDayActive = true;
        if (callup.role === '투수') {
          if (!t.rotationOrder.includes(callup.id) && !t.bullpenOrder.includes(callup.id)) {
            if (callup.pitchRole === '선발') callup.pitchRole = '중간계투';
            t.bullpenOrder.push(callup.id);
          }
        } else if (!t.lineupOrder.includes(callup.id) && !t.benchOrder.includes(callup.id)) {
          t.benchOrder.push(callup.id);
        }
      }
      // 3) AI 구단 개막 1군 최소 2포수 체제 보장 (백업 포수 누락 시 2군 최상위 포수 콜업 + 벤치 최하위 야수 2군 조정)
      const actAfterFill = getActiveFirst();
      const firstCatcherCount = actAfterFill.filter((p) => p.role === '타자' && p.position === 'C').length;
      if (firstCatcherCount < 2) {
        const backupCatcher2 = Object.values(next.players)
          .filter(
            (p) =>
              p.teamId === tid &&
              p.rosterTier === '2군' &&
              p.role === '타자' &&
              p.position === 'C' &&
              !isMilitaryServing(p.militaryStatus) &&
              p.ability >= 52
          )
          .sort((a, b) => b.ability - a.ability)[0];
        if (backupCatcher2) {
          const protectedSet = new Set<string>([...t.lineupOrder, ...t.rotationOrder]);
          const swapOutBat = actAfterFill
            .filter(
              (p) =>
                p.role === '타자' &&
                p.position !== 'C' &&
                !protectedSet.has(p.id) &&
                p.category === '국내'
            )
            .sort((a, b) => a.ability - b.ability)[0];
          if (swapOutBat) {
            swapOutBat.rosterTier = '2군';
            swapOutBat.gameDayActive = false;
            t.benchOrder = t.benchOrder.filter((id) => id !== swapOutBat.id);
            backupCatcher2.rosterTier = '1군';
            backupCatcher2.gameDayActive = true;
            if (!t.lineupOrder.includes(backupCatcher2.id) && !t.benchOrder.includes(backupCatcher2.id)) {
              t.benchOrder.push(backupCatcher2.id);
            }
          }
        }
      }

      // 3-1) 등록 30명 중 당일 출장 28명 확정
      normalizeGameDayActiveInPlace(next, tid, { fill: true });

      // 4) KBO 정식 등록선수 정원(68명) 준수: 상무 복무자 제외 1군+2군 합계가 68명 초과 시 2군 최하위 국내 자원을 육성선수 전환
      const officialClubPlayers = Object.values(next.players).filter(
        (p) =>
          p.teamId === tid &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus)
      );
      if (officialClubPlayers.length > 68) {
        const overflow = officialClubPlayers.length - 68;
        const devDemotePool = officialClubPlayers
          .filter(
            (p) =>
              p.rosterTier === '2군' &&
              p.category === '국내' &&
              !isMilitaryServing(p.militaryStatus)
          )
          .sort((a, b) => {
            // 당해 입단 1~5라운드 신인 보호
            const aTopRookie =
              a.acquisitionInfo?.type === '드래프트' &&
              a.acquisitionInfo.draftYear === nextSeasonNum &&
              (a.acquisitionInfo.draftRound ?? 99) <= 5
                ? 1
                : 0;
            const bTopRookie =
              b.acquisitionInfo?.type === '드래프트' &&
              b.acquisitionInfo.draftYear === nextSeasonNum &&
              (b.acquisitionInfo.draftRound ?? 99) <= 5
                ? 1
                : 0;
            if (aTopRookie !== bTopRookie) return aTopRookie - bTopRookie;
            return a.ability - b.ability || a.potential - b.potential;
          });
        for (let i = 0; i < Math.min(overflow, devDemotePool.length); i++) {
          devDemotePool[i].rosterTier = '육성';
          devDemotePool[i].gameDayActive = false;
          reassignNonConflictingUniformNumber(next, devDemotePool[i], tid);
        }
      }

      assignTeamBullpenRolesInPlace(next, tid, { forceReassign: false });
    }
  }

  // 전 활성 구단 개막전 등번호 중복 일괄 정리 (프랜차이즈 1군 주전 기존 번호 우선 유지, 영구결번 회피, 육성 100번대 준수)
  for (const tid of activeTeams) {
    const retiredNums = getTeamRetiredNumbers(next, tid);
    const usedNums = new Set<number>(retiredNums);
    const activeRoster = Object.values(next.players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보'
      )
      .sort((a, b) => {
        const tierScore = (x: Player) => (x.rosterTier === '1군' ? 3 : x.rosterTier === '2군' ? 2 : 1);
        const diffTier = tierScore(b) - tierScore(a);
        if (diffTier !== 0) return diffTier;
        const diffTenure = (b.clubTenureSeasons ?? 0) - (a.clubTenureSeasons ?? 0);
        if (diffTenure !== 0) return diffTenure;
        return b.ability - a.ability;
      });
    for (const pl of activeRoster) {
      const curNum = pl.uniformNumber;
      const isDevTier = pl.rosterTier === '육성';
      const numFitsTier =
        typeof curNum === 'number' && (isDevTier ? curNum >= 100 && curNum <= 149 : curNum >= 0 && curNum <= 99);
      if (numFitsTier && !usedNums.has(curNum!)) {
        usedNums.add(curNum!);
        continue;
      }
      // 1군/2군 정식선수는 1~99, 육성선수는 100~129 우선 탐색
      const start = pl.rosterTier === '육성' ? 100 : 1;
      const end = pl.rosterTier === '육성' ? 140 : 99;
      let picked: number | null = null;
      for (let n = start; n <= end; n++) {
        if (!usedNums.has(n)) {
          picked = n;
          break;
        }
      }
      if (picked === null) {
        for (let n = 1; n <= 199; n++) {
          if (!usedNums.has(n)) {
            picked = n;
            break;
          }
        }
      }
      if (picked !== null) {
        pl.uniformNumber = picked;
        usedNums.add(picked);
      }
    }
  }

  // 장기 왕조 세이브 용량 폭증 방지: 롤링 로그 상한 정리
  if (next.growthLogs.length > 300) {
    next.growthLogs = next.growthLogs.slice(-300);
  }
  if (next.injuryLogs.length > 200) {
    next.injuryLogs = next.injuryLogs.slice(-200);
  }
  if (next.transactionLogs.length > 400) {
    next.transactionLogs = next.transactionLogs.slice(0, 400);
  }
  for (const pl of Object.values(next.players)) {
    if (pl.ootpRatings?.growthHistory && pl.ootpRatings.growthHistory.length > 12) {
      pl.ootpRatings.growthHistory = pl.ootpRatings.growthHistory.slice(0, 12);
    }
  }

  // Preserve all-time rivalry H2H & heat while resetting seasonal H2H counters
  resetRivalriesForNewSeason(next);

  // 차기 시즌 롤오버 과정 중 발생한 FA/외국인 계약금 지출로 현금이 적자 전환된 경우 지출 제한 동기화 + 미지급금 자동 정산
  if (next.finances.cashBalanceBillion !== null && next.finances.cashBalanceBillion < 0) {
    next.finances.cumulativeDeficitBillion = Number(
      Math.abs(next.finances.cashBalanceBillion).toFixed(2)
    );
    next.finances.spendingFrozenReason = `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
  }
  autoSettleUnpaidObligationsInPlace(next, { dateIso: `${nextSeasonNum}-03-01` });

  // 2027+ 개정 최저연봉 3,300만 원(0.33억) 바닥 보정 및 전역 OVR <= POT 불변식 보장
  const nextMinSal = getKboMinSalaryBillion(nextSeasonNum);
  for (const p of Object.values(next.players)) {
    if (
      p.category === '국내' &&
      p.contract.currency === 'KRW' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.contract.annualSalary > 0 &&
      p.contract.annualSalary < nextMinSal
    ) {
      p.contract.annualSalary = nextMinSal;
    }
    p.foreignReplacementReviewFlagged = false;
    p.roleChangeDissatisfactionNote = undefined;
  }
  sanitizeCareerOvrPotInPlace(next);

  if (next.finances.sponsor) {
    const sp = next.finances.sponsor;
    const rem = (sp.yearsRemaining ?? sp.contractYears ?? 1) - 1;
    if (rem <= 0) {
      sp.yearsRemaining = 0;
      sp.status = '만료';
      next.transactionLogs.unshift({
        id: `tx-sponsor-exp-${next.season}`,
        date: `${next.season}-03-01`,
        type: '재정',
        teamId: next.playerTeamId,
        summary: `메인 스폰서 계약 만료: ${sp.name} (재협상/신규 체결 필요)`,
        detail: '구단 재정 & 저장 메뉴에서 새 조건으로 재계약하거나 다른 스폰서를 선택하세요.',
      });
    } else {
      sp.yearsRemaining = rem;
      sp.status = '계약중';
    }
  }

  if (enterOffseasonFirst) {
    // 새 시즌 오프시즌 단장실 개장: 전환 전 공시된 만료 FA 선수 기준으로 새 시즌 FA 시장 동기화
    syncFaCompetitionMarketInPlace(next, `${next.season}-01-05`);
    pushNews(next, {
      date: `${next.season}-01-05`,
      category: '경기·시리즈',
      headline: `[${next.season}시즌 돌입] 새 연도 전환 완료 · ${next.season} 오프시즌 단장실 개장!`,
      body: `${finishedSeasonNum}시즌 결산과 연도 전환이 완료되어 ${next.season}시즌 스토브리그(오프시즌 단장실)에 돌입합니다.${dischargedList.length > 0 ? ` · 상무 전역 복귀: ${dischargedList.join(', ')}` : ''}`,
      teamId: next.playerTeamId,
      isHighlight: true,
    });
  } else {
    pushNews(next, {
      date: `${next.season}-03-01`,
      category: '경기·시리즈',
      headline: `[${next.season} KBO 개막] 전 구단 새 시즌 출격 · 드래프트 1순위 ${reverseOrder[0]}`,
      body: `${next.season}시즌 정규리그가 개막합니다. ${KBO_TEAMS[next.playerTeamId].name} 목표: ${next.ownerEval.targetRankLabel}${dischargedList.length > 0 ? ` · 상무 전역 복귀: ${dischargedList.join(', ')}` : ''}`,
      teamId: next.playerTeamId,
      isHighlight: true,
    });
  }

  next.transactionLogs.unshift({
    id: `tx-newseason-${next.season}`,
    date: `${next.season}-03-01`,
    type: '엔트리',
    teamId: next.playerTeamId,
    summary: `${next.season}시즌 개막 준비 완료 (전원 +1세 · 비시즌 성장 ${offseasonGrownCount}명 / 노쇠화 ${offseasonDeclinedCount}명)`,
    detail:
      retiredNames.length > 0
        ? `우리 구단 은퇴: ${retiredNames.join(', ')} · 드래프트 역순(${reverseOrder[0]} 1순위) 반영`
        : `전년도 성적 역순(${reverseOrder[0]} 1순위) 드래프트 및 신규 해외 마켓 갱신 완료`,
  });

  for (const tid of activeTeams) {
    assignTeamBullpenRolesInPlace(next, tid);
    // AI 구단은 새 시즌 개막 시 OOTP 세부 능력치·감독 성향 기반 현실적 1~9번 타순 재편성 (사용자 수동 타순은 보존)
    if (tid !== next.playerTeamId) {
      const opt = optimizeBattingLineup(next, tid);
      if (opt.lineupOrder.length === 9) {
        const ts = next.teams[tid];
        ts.lineupOrder = [...opt.lineupOrder];
        ts.lineupPositions = { ...opt.lineupPositions };
        const starterSet = new Set(opt.lineupOrder);
        ts.benchOrder = Object.values(next.players)
          .filter((p) => p.teamId === tid && p.role === '타자' && p.rosterTier === '1군' && !starterSet.has(p.id))
          .sort((a, b) => b.ability - a.ability)
          .map((p) => p.id);
      }
    }
  }
  ensureCareerOotpRatingsInPlace(next);
  syncCareerContractEndSeasonsInPlace(next);
  // 매 시즌 종료 → 차기 시즌 개막 시 전체 선수 신인왕 자격 자동 재계산 (직전 시즌 1군 이닝·타석 반영)
  syncSeasonRookieEligibilityInPlace(next);
  // 모든 오프시즌 계약·방출·입대·은퇴 정산 직후 AI 구단 샐러리캡 하한(Floor) 최종 준수 보정
  enforceAiClubSalaryCapFloorsInPlace(next, nextSeasonNum);

  if (enterOffseasonFirst) {
    // 연도 전환 전후 트레이드 시장 일원화: 은퇴·FA·이적 등으로 무효화된 제안만 정리하고 유효한 대기 제안은 보존,
    // 대기 제안이 없으면 오프시즌 단장실 개장과 동시에 스토브리그 트레이드 제안을 1회 생성
    pruneInvalidPendingIncomingOffersInPlace(next);
    if (getPendingIncomingTradeOffers(next).length === 0) {
      const tradeRng = new SeededRng((next.seed + nextSeasonNum * 9973 + 31) >>> 0);
      refreshIncomingTradeOffers(next, tradeRng, `${next.season}-01-05`);
    }
  }

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export interface ExternalFaListing {
  player: Player;
  grade: 'A' | 'B' | 'C';
  compensationRule: string;
  fairYears: number;
  maxRealisticYears: number;
  fairTotalBillion: number;
  fairAavBillion: number;
  minAcceptableAavBillion: number;
  cashCompBillion: number;
  protectionLimit: 20 | 25 | null;
  tierLabel: RealisticFaValuation['tierLabel'];
  isMegaFranchise: boolean;
  franchiseScore: number;
  estimatedWar: number;
  marketDemandMult: number;
  competingClubCount: number;
  unclaimedRounds: number;
  valuationSummary: string;
  breakdown: FaContractBreakdown;
}

export function buildFaListing(career: CareerSave, p: Player): ExternalFaListing | null {
  const q = computeFaQualification(career, p);
  const faCycleSeason = getFaMarketCycleSeason(career);
  const val = evaluateFaGradeAndComp(career, p);
  const grade: 'A' | 'B' | 'C' | null = p.releasedAfter2026
    ? 'C'
    : faCycleSeason === 2027 && p.faApproved2027Grade
    ? p.faApproved2027Grade
    : q.grade ?? (p.rosterTier === 'FA' ? val.grade : null);
  if (!grade) return null;
  const faRule = getKboFaCompensationRuleForSeason(faCycleSeason, grade);
  const minSal = getKboMinSalaryBillion(faCycleSeason);
  const prevSalBasis = Math.max(
    minSal,
    p.contract.currency === 'KRW' && (p.contract.annualSalary ?? 0) > 0
      ? p.contract.annualSalary
      : (p.previousAnnualSalary ?? 0) > 0
      ? p.previousAnnualSalary!
      : 1.0
  );
  const syncedCashCompBillion = p.releasedAfter2026
    ? 0
    : Number(
        (
          prevSalBasis *
          (grade === 'C' ? faRule.cashOnlyRatio : faRule.cashWithPlayerRatio)
        ).toFixed(2)
      );
  const protectionLimit: 20 | 25 | null = p.releasedAfter2026
    ? null
    : grade === 'A'
    ? 20
    : grade === 'B'
    ? 25
    : null;
  const compensationRule = p.releasedAfter2026
    ? '방출 자유계약 (보상금·보상선수 없음)'
    : q.grade === grade && q.compensationRule
    ? q.compensationRule
    : grade === 'A'
    ? 'A등급: 보호선수 20인 외 보상선수 1명 + 직전 연봉 200% (또는 연봉 300%)'
    : grade === 'B'
    ? 'B등급: 보호선수 25인 외 보상선수 1명 + 직전 연봉 100% (또는 연봉 200%)'
    : 'C등급: 보상선수 없음 · 직전 연봉 150% 금전 보상';
  return {
    player: p,
    grade,
    compensationRule,
    fairYears: val.fairYears,
    maxRealisticYears: val.maxRealisticYears,
    fairTotalBillion: val.fairTotalBillion,
    fairAavBillion: val.fairAavBillion,
    minAcceptableAavBillion: val.minAcceptableAavBillion,
    cashCompBillion: syncedCashCompBillion,
    protectionLimit,
    tierLabel: val.tierLabel,
    isMegaFranchise: val.isMegaFranchise,
    franchiseScore: val.franchiseScore,
    estimatedWar: val.estimatedWar,
    marketDemandMult: val.marketDemandMult,
    competingClubCount: val.competingClubCount,
    unclaimedRounds: val.unclaimedRounds,
    valuationSummary: val.valuationSummary,
    breakdown: val.breakdown,
  };
}

/**
 * 144경기 정규시즌 완주 시 1군 소속 국내 선수의 연차(+1) 및 누적 1군 등록일수(145일/시즌)를
 * 오프시즌 포스팅(7시즌) · FA 공시(8시즌) 직전에 1회만 확정 반영합니다.
 * (144경기당 +1일만 누적되어 145일 기준에 1일 미달하던 오차 원천 해소 · 중복 가산 방지)
 */
export function finalizeCompletedSeasonRegistrationInPlace(career: CareerSave): number {
  if (career.lastServiceCreditedSeason === career.season) return 0;
  career.lastServiceCreditedSeason = career.season;
  let creditedCount = 0;

  for (const p of Object.values(career.players)) {
    if (p.category !== '국내') continue;
    if (
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === '제외후보' ||
      p.rosterTier === 'FA'
    ) {
      continue;
    }
    if (isMilitaryServing(p.militaryStatus)) continue;

    if (p.rosterTier === '1군') {
      p.serviceYears = (p.serviceYears ?? 0) + 1;
      creditedCount += 1;
    }
    const minDaysForService = (p.serviceYears ?? 0) * 145 + (p.nationalTeamBonusDays ?? 0);
    if ((p.registrationDays ?? 0) < minDaysForService) {
      p.registrationDays = minDaysForService;
    }
    const faQual = computeFaQualification(career, p);
    p.contract.isFAEligible = faQual.isFaEligible;
    p.contract.faGrade = faQual.grade;
  }

  return creditedCount;
}

/**
 * 시즌 종료·FA 공시 시점에 계약이 만료되고 FA 자격을 취득한 선수를 소속 구단 로스터에서 자동 이탈(rosterTier='FA')시킵니다.
 * 원소속 구단은 formerTeamId에 보존되어 재계약(무보상) 또는 타 구단 이적(A/B/C등급 보상)에 반영됩니다.
 */
export function releaseExpiredFaPlayersToMarket(
  career: CareerSave,
  dateStr = `${career.season}-11-16`
): Player[] {
  if (career.faReleasedSeason === career.season) return [];
  // 연도 전환이 완료된 직후의 새 시즌 오프시즌에서는 직전 시즌(season - 1) FA 공시가 이미 끝났으므로 중복 실행 및 미진행 시즌 연차 가산 차단
  if (
    career.phase === 'OFFSEASON' &&
    career.offseasonRolledOverSeason === career.season &&
    (career.faReleasedSeason === career.season - 1 || career.gamesPlayed < career.totalRegularGames)
  ) {
    return [];
  }
  if (career.gamesPlayed >= career.totalRegularGames) {
    finalizeCompletedSeasonRegistrationInPlace(career);
  }

  const faCycleSeason = getFaMarketCycleSeason(career);
  const departedAll: Player[] = [];
  const departedMyClub: Player[] = [];

  for (const p of Object.values(career.players)) {
    if (p.category !== '국내') continue;
    if (
      p.rosterTier === 'FA' ||
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === '육성' ||
      p.rosterTier === '제외후보'
    ) {
      continue;
    }
    if (isMilitaryServing(p.militaryStatus)) continue;
    if (p.signedAsFaSeason === faCycleSeason) continue;
    // 차기 시즌(또는 전환된 오프시즌 당해 시즌)까지 이미 확정 계약이 남아 있는 선수는 만료 FA로 오분류하지 않음
    const activeContractMinEndSeason =
      career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season
        ? career.season
        : career.season + 1;
    const contractYears = Math.max(1, p.contract.years ?? 1);
    const effectiveEndSeason = Math.max(
      p.contract.endSeason ?? 0,
      p.contract.pendingExtension?.endSeason ?? 0,
      typeof p.contract.startSeason === 'number' && p.contract.startSeason > 0
        ? p.contract.startSeason + contractYears - 1
        : 0,
      typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason > 0
        ? p.signedAsFaSeason + contractYears - 1
        : 0
    );
    if (
      (p.contract.status === '확정' || Boolean(p.contract.pendingExtension)) &&
      effectiveEndSeason >= activeContractMinEndSeason
    ) {
      if (!p.contract.pendingExtension && (p.contract.endSeason ?? 0) < effectiveEndSeason) {
        p.contract.endSeason = effectiveEndSeason;
      }
      continue;
    }

    // 시즌 종료 시점에 잔여 계약이 1년 이하(해당 시즌 만료)이며 FA 자격을 충족한 경우
    if (p.contract.yearsRemaining > 1) continue;
    const faQual = computeFaQualification(career, p);
    if (!faQual.isFaEligible || !faQual.grade) continue;

    const prevTeam = p.teamId;
    if (p.contract.currency === 'KRW' && (p.contract.annualSalary ?? 0) > 0) {
      p.previousAnnualSalary = p.contract.annualSalary;
    }
    p.formerTeamId = prevTeam;
    p.rosterTier = 'FA';
    p.gameDayActive = false;
    p.contract.status = '만료';
    p.contract.yearsRemaining = 0;
    p.contract.isFAEligible = true;
    p.contract.faGrade = faQual.grade;

    detachDepartedPlayerFromClubInPlace(career, p, prevTeam);
    syncActingCaptainInPlace(career, prevTeam);

    departedAll.push(p);
    if (prevTeam === career.playerTeamId) {
      departedMyClub.push(p);
    }
  }

  // Ensure each team's lineup & rotation backfill cleanly from remaining 1군/2군 depth
  for (const tid of getActiveTeamIds(career)) {
    const ts = career.teams[tid];
    if (!ts) continue;
    if (ts.lineupOrder.length < 9) {
      const fillers = Object.values(career.players)
        .filter(
          (pl) =>
            pl.teamId === tid &&
            pl.role === '타자' &&
            (pl.rosterTier === '1군' || pl.rosterTier === '2군') &&
            !pl.injury &&
            !isMilitaryServing(pl.militaryStatus) &&
            !pl.overseasTrainingLocation &&
            !ts.lineupOrder.includes(pl.id)
        )
        .sort((a, b) => (a.rosterTier === '1군' ? 0 : 1) - (b.rosterTier === '1군' ? 0 : 1) || b.ability - a.ability);
      const relLimits = getKboFirstTeamRosterLimits(career);
      let cur1stCnt = Object.values(career.players).filter((pl) => pl.teamId === tid && pl.rosterTier === '1군').length;
      let curActCnt = Object.values(career.players).filter(
        (pl) => pl.teamId === tid && pl.rosterTier === '1군' && pl.gameDayActive
      ).length;
      for (const f of fillers) {
        if (ts.lineupOrder.length >= 9) break;
        if (f.rosterTier !== '1군') {
          if (cur1stCnt >= relLimits.maxRegistered) continue;
          f.rosterTier = '1군';
          cur1stCnt++;
        }
        if (!f.gameDayActive && curActCnt < relLimits.maxGameDayActive) {
          f.gameDayActive = true;
          curActCnt++;
        }
        ts.lineupOrder.push(f.id);
        ts.lineupPositions[f.id] = f.position;
        ts.benchOrder = ts.benchOrder.filter((id) => id !== f.id);
      }
      reconcileTeamLineupPositionsInPlace(career, tid);
    }
  }

  career.faReleasedSeason = career.season;

  if (departedMyClub.length > 0) {
    const names = departedMyClub.map((p) => `${p.name}(${p.contract.faGrade}등급)`).join(', ');
    career.transactionLogs.unshift({
      id: `tx-fa-depart-${career.season}`,
      date: dateStr,
      type: '계약',
      teamId: career.playerTeamId,
      summary: `FA 자격 취득으로 구단 자동 이탈 (${departedMyClub.length}명): ${names} → FA 시장 등록`,
      detail: 'FA 탭에서 원소속팀 재계약 협상(보상 없음)을 진행하지 않으면 차기 시즌 타 구단으로 이적할 수 있습니다.',
    });
    pushNews(career, {
      date: dateStr,
      category: '이적·계약',
      headline: `[FA 공시] ${KBO_TEAMS[career.playerTeamId].shortName} ${departedMyClub[0].name}${
        departedMyClub.length > 1 ? ` 외 ${departedMyClub.length - 1}명` : ''
      }, FA 자격 취득으로 팀 자동 이탈`,
      body: `${names} 선수가 FA 자격을 취득해 소속 구단 로스터에서 자동 이탈하여 KBO FA 시장에 등록되었습니다. 재계약을 원할 경우 [계약·FA·트레이드 > FA] 탭에서 협상하세요.`,
      teamId: career.playerTeamId,
      isHighlight: true,
    });
  }

  // FA 공시 직후 10개 구단 FA 경쟁 입찰 시장 자동 동기화
  syncFaCompetitionMarketInPlace(career, dateStr);

  return departedAll;
}

/**
 * 해당 선수가 현재 FA 시장에서 이미 계약이 마감되었거나(계약완료·MLB진출확정·기계약) 시장 대상이 아닌지 판정
 */
function isPlayerClosedInFaMarket(career: CareerSave, p: Player, faCycleSeason: number): boolean {
  if (p.signedAsFaSeason === faCycleSeason) return true;
  const faComp =
    career.faCompetition?.season === faCycleSeason ? career.faCompetition : undefined;
  const neg = faComp?.negotiations[p.id];
  if (neg && (neg.status === '계약완료' || neg.mlbStatus === 'MLB진출확정')) {
    return true;
  }
  if (
    p.rosterTier !== 'FA' &&
    p.contract.status === '확정' &&
    (p.contract.endSeason ?? 0) >= faCycleSeason
  ) {
    return true;
  }
  return false;
}

/**
 * 우리 구단 소속이었다가 공식 FA 자격을 취득해 자동 이탈한 국내 선수 목록 (원소속 재계약 대상 · 보상 없음)
 * - 이미 구단에서 방출/재계약 불가로 떠난 선수(releasedAfter2026 · releaseNote)와 외국인/아시아쿼터(예: 키움 브룩즈)는 엄격 제외
 */
export function getMyDepartedFaPlayers(career: CareerSave): ExternalFaListing[] {
  const faCycleSeason = getFaMarketCycleSeason(career);
  const postedDoneIds = new Set(
    (career.postingRecords ?? [])
      .filter((r) => r.status === '계약성사')
      .map((r) => r.playerId)
  );
  return Object.values(career.players)
    .filter(
      (p) =>
        p.category === '국내' &&
        p.rosterTier === 'FA' &&
        !p.releasedAfter2026 &&
        !p.releaseNote &&
        Boolean(p.contract.isFAEligible || p.faApproved2027Grade) &&
        !postedDoneIds.has(p.id) &&
        (p.formerTeamId ?? p.teamId) === career.playerTeamId &&
        !isPlayerClosedInFaMarket(career, p, faCycleSeason)
    )
    .map((p) => buildFaListing(career, p))
    .filter((x): x is ExternalFaListing => x !== null)
    .sort((a, b) => b.player.ability - a.player.ability);
}

export function getExternalFaMarket(
  career: CareerSave,
  options?: { fogOfWarScouting?: boolean }
): ExternalFaListing[] {
  const faCycleSeason = getFaMarketCycleSeason(career);
  const postedDoneIds = new Set(
    (career.postingRecords ?? [])
      .filter((r) => r.status === '계약성사')
      .map((r) => r.playerId)
  );
  const waiverBannedIds = new Set(
    (career.unclaimedFreeAgents ?? [])
      .filter((u) => u.status === '당해시즌계약금지' || career.season < u.eligibleSeason)
      .map((u) => u.player.id)
  );
  const pool = Object.values(career.players).filter((p) => {
    if (p.category !== '국내') return false;
    if (p.rosterTier === '해외이적' || p.rosterTier === '은퇴' || p.rosterTier === '제외후보') return false;
    if (postedDoneIds.has(p.id)) return false;
    if (waiverBannedIds.has(p.id)) return false;
    if (isMilitaryServing(p.militaryStatus)) return false;
    if (isPlayerClosedInFaMarket(career, p, faCycleSeason)) return false;
    const originTeam = p.formerTeamId ?? p.teamId;
    if (originTeam === career.playerTeamId) return false;
    // 실제 공시된 FA 또는 오프시즌 계약 만료(0년) FA 자격 선수만 시장에 노출 (기계약 1·2군 선수 오노출 원천 차단)
    if (p.rosterTier === 'FA' || p.contract.status === 'FA') return true;
    return (
      career.phase === 'OFFSEASON' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      p.contract.yearsRemaining <= 0 &&
      Boolean(p.contract.isFAEligible)
    );
  });

  return pool
    .map((p) => buildFaListing(career, p))
    .filter((x): x is ExternalFaListing => x !== null)
    .sort((a, b) => {
      const tierDiff = (b.player.rosterTier === 'FA' ? 1 : 0) - (a.player.rosterTier === 'FA' ? 1 : 0);
      if (tierDiff !== 0) return tierDiff;
      if (options?.fogOfWarScouting) {
        const sa = getScoutedSortValues(career, a.player, true);
        const sb = getScoutedSortValues(career, b.player, true);
        return sb.ovr - sa.ovr || sb.pot - sa.pot || a.player.name.localeCompare(b.player.name, 'ko');
      }
      return b.player.ability - a.player.ability;
    });
}

export function signExternalFaPlayer(
  career: CareerSave,
  playerId: string,
  offerYears: number,
  offerTotalBillion: number,
  options?: {
    fromPendingApproval?: boolean;
    structuredTerms?: {
      annualSalariesByYear: number[];
      signingBonusBillion: number;
      incentiveTotalBillion: number;
      incentiveConditionCode?: ContractIncentiveConditionCode;
      incentiveTarget?: string;
      optionType: '없음' | '구단옵션' | '선수옵션' | '상호옵션';
      optionYearSalaryBillion?: number;
      optionBuyoutBillion?: number;
    };
  }
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  accepted: boolean;
  message: string;
  needsProtectionList: boolean;
} {
  if (!Number.isFinite(offerYears) || offerYears < 1 || !Number.isFinite(offerTotalBillion) || offerTotalBillion <= 0) {
    throw new Error('유효한 FA 계약 연수와 총액을 입력해 주세요.');
  }

  const { nextCareer, backupSnapshot, result } = executeAtomicCareerMutation(career, (next) => {
    ensureFranchiseState(next);
    ensureDeepFranchiseState(next);
    ensureCompetitiveBalanceState(next);

    const p = next.players[playerId];
    if (!p) throw new Error('대상 FA 선수를 찾을 수 없습니다.');
    if (p.rosterTier === '해외이적' || p.rosterTier === '은퇴' || p.rosterTier === '제외후보') {
      throw new Error('이미 해외 진출 또는 은퇴 처리되어 FA 계약 대상이 아닌 선수입니다.');
    }
    const bannedWaiverFa = (next.unclaimedFreeAgents ?? []).find(
      (u) => u.player.id === p.id && (u.status === '당해시즌계약금지' || next.season < u.eligibleSeason)
    );
    if (bannedWaiverFa) {
      throw new Error(
        `${p.name} 선수는 ${bannedWaiverFa.waivedSeason}시즌 웨이버 미영입 자유계약선수로, ${bannedWaiverFa.eligibleSeason}시즌부터 KBO 구단과 계약할 수 있습니다.`
      );
    }

    const faCycleSeason = getFaMarketCycleSeason(next);
    const pendingNeg =
      next.faCompetition?.season === faCycleSeason
        ? next.faCompetition.negotiations[playerId]
        : undefined;
    const pendingUserBid =
      pendingNeg?.status === '단장승인대기' && pendingNeg.pendingWinnerTeamId === next.playerTeamId
        ? pendingNeg.bids.find((b) => b.teamId === next.playerTeamId)
        : undefined;
    const isPendingGmApproval =
      Boolean(pendingUserBid) &&
      (Boolean(options?.fromPendingApproval) ||
        (Math.round(offerYears) >= pendingUserBid!.years &&
          offerTotalBillion >= pendingUserBid!.totalBillion - 0.05));

    const originTeam = pendingNeg?.formerTeamId ?? p.formerTeamId ?? p.teamId;
    const isOwnOffseasonExpiringFa =
      p.teamId === next.playerTeamId &&
      next.phase === 'OFFSEASON' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      (p.contract.yearsRemaining ?? 0) <= 0 &&
      Boolean(p.contract.isFAEligible);
    const isOwnFormerFa =
      (p.rosterTier === 'FA' && originTeam === next.playerTeamId) || isOwnOffseasonExpiringFa;
    if (next.pendingFaProtection && !isOwnFormerFa) {
      throw new Error('먼저 진행 중인 FA 보상선수 보호명단 제출을 완료해야 다음 외부 FA 계약을 체결할 수 있습니다.');
    }
    const isReleasedFreeAgent = Boolean(p.releasedAfter2026);
    const lifetimeRetention = isLifetimeOneClubFaRetentionPlayer(next, p, originTeam);
    const isExternalLifetimeAnchor =
      !isOwnFormerFa && !isReleasedFreeAgent && lifetimeRetention.isLifetimeAnchor;

    if (!isOwnFormerFa && p.teamId === next.playerTeamId && p.rosterTier !== 'FA') {
      throw new Error('이미 우리 구단과 계약되어 있는 선수입니다 (중복 계약 방지).');
    }
    if (p.signedAsFaSeason === faCycleSeason) {
      throw new Error('이미 올 시즌 FA 계약을 체결한 선수입니다 (중복 계약 방지).');
    }
    if (
      !isOwnFormerFa &&
      !isReleasedFreeAgent &&
      getTeamExternalFaSigningCount(next, next.playerTeamId) >= MAX_EXTERNAL_FA_PER_CLUB
    ) {
      throw new Error(
        `KBO 규정상 단일 시즌(${faCycleSeason}시즌) 외부 FA 영입은 최대 ${MAX_EXTERNAL_FA_PER_CLUB}명까지 가능합니다. (원소속팀 FA 재계약은 제한 없음)`
      );
    }

    const listing =
      (isOwnFormerFa
        ? getMyDepartedFaPlayers(next).find((x) => x.player.id === playerId)
        : getExternalFaMarket(next).find((x) => x.player.id === playerId)) ??
      (p.rosterTier === 'FA' || isOwnFormerFa || isPendingGmApproval ? buildFaListing(next, p) : null);
    if (!listing) {
      throw new Error('현재 FA 자격을 충족하지 않은 선수입니다.');
    }

    const maxRealisticYears = getMaxRealisticFaYears(p.age, p.ability, {
      isMegaFranchise: listing.isMegaFranchise,
      franchiseScore: listing.franchiseScore,
      potential: p.potential,
      isReliever: p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발',
    });
    const effectiveMaxYears =
      isPendingGmApproval && pendingUserBid
        ? Math.max(maxRealisticYears, pendingUserBid.years)
        : maxRealisticYears;
    if (Math.round(offerYears) > effectiveMaxYears) {
      throw new Error(
        `계약 기간 현실성 제한: 만 ${p.age}세 ${p.name} 선수의 최대 현실적 FA 계약 기간은 ${effectiveMaxYears}년입니다.`
      );
    }

    const structured = options?.structuredTerms;
    const exactBreakdown = calculateExactFaContractBreakdown(offerTotalBillion, offerYears, {
      age: p.age,
      injuryHistoryCount: p.injuryHistoryCount,
      season: faCycleSeason,
    });
    const signingBonus = structured
      ? Number(Math.max(0, structured.signingBonusBillion).toFixed(2))
      : exactBreakdown.signingBonusBillion;
    const cComp = !isOwnFormerFa && !isReleasedFreeAgent && listing.grade === 'C' ? listing.cashCompBillion : 0;
    const upFrontCash = Number((signingBonus + cComp).toFixed(2));
    if (next.finances.cashBalanceBillion === null || next.finances.cashBalanceBillion >= 0) {
      next.finances.spendingFrozenReason = null;
      next.finances.cumulativeDeficitBillion = 0;
    } else if (next.finances.spendingFrozenReason && offerTotalBillion > 3.0) {
      throw new Error(
        `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한 (총액 3억 초과 FA 계약 제한)`
      );
    }
    if (
      next.finances.cashBalanceBillion !== null &&
      upFrontCash > 0 &&
      next.finances.cashBalanceBillion < upFrontCash
    ) {
      throw new Error(`계약금${cComp > 0 ? '+C등급 보상금' : ''}(${upFrontCash}억 원)이 보유 자금을 초과합니다.`);
    }

    // 단장 최종 승인 대기(이미 선수가 우리 구단 제안을 최우선 수락한 상태)에서는 에이전트 재심사·경쟁 거절을 재실행하지 않고 즉시 체결
    const ownClubFairBase = lifetimeRetention.isLifetimeAnchor
      ? Number((listing.fairTotalBillion * 0.88).toFixed(1))
      : listing.isMegaFranchise
      ? Number((listing.fairTotalBillion * 0.96).toFixed(1))
      : Number((listing.fairTotalBillion * 0.94).toFixed(1));
    const externalFairBase = isExternalLifetimeAnchor
      ? Number((listing.fairTotalBillion * 1.38).toFixed(1))
      : listing.fairTotalBillion;
    const evalRes = isPendingGmApproval
      ? {
          accepted: true,
          reason: `${p.name} 선수가 단장 최종 승인을 통해 ${exactBreakdown.years}년 총액 ${exactBreakdown.totalBillion.toFixed(1)}억 원 계약을 확정했습니다.`,
        }
      : evaluatePlayerContractAcceptance(
          next,
          p,
          offerTotalBillion,
          offerYears,
          isOwnFormerFa ? ownClubFairBase : externalFairBase,
          listing.fairYears
        );
    if (!evalRes.accepted) {
      return {
        accepted: false,
        message: isExternalLifetimeAnchor
          ? `[원소속팀 잔류 의사 높음] ${p.name} 선수는 ${KBO_TEAMS[originTeam].name} 잔류 의사가 매우 강해 이번 제안(${exactBreakdown.years}년 ${exactBreakdown.totalBillion.toFixed(1)}억)을 거절했습니다. 영입하려면 기준(약 ${externalFairBase.toFixed(1)}억 이상)을 크게 상회하는 파격 조건이 필요합니다.`
          : evalRes.reason,
        needsProtectionList: false,
      };
    }

    const fromTeam = originTeam;
    if (!isOwnFormerFa && !isReleasedFreeAgent) {
      applyFranchiseStarTransferConsequencesInPlace(next, p, fromTeam, next.playerTeamId, 'FA');
    }
    if (next.teams[fromTeam]) {
      const wasInLineup = next.teams[fromTeam].lineupOrder.includes(p.id);
      if (!isOwnFormerFa) {
        detachDepartedPlayerFromClubInPlace(next, p, fromTeam);
        syncActingCaptainInPlace(next, fromTeam);
      } else {
        next.teams[fromTeam].lineupOrder = next.teams[fromTeam].lineupOrder.filter((id) => id !== p.id);
        next.teams[fromTeam].benchOrder = next.teams[fromTeam].benchOrder.filter((id) => id !== p.id);
        next.teams[fromTeam].rotationOrder = next.teams[fromTeam].rotationOrder.filter((id) => id !== p.id);
        next.teams[fromTeam].bullpenOrder = next.teams[fromTeam].bullpenOrder.filter((id) => id !== p.id);
        if (next.teams[fromTeam].lineupPositions) {
          delete next.teams[fromTeam].lineupPositions[p.id];
        }
      }
      if (wasInLineup) {
        reconcileTeamLineupPositionsInPlace(next, fromTeam);
      }
    }
    p.userTradeBlocked = undefined;

    const minFaSal = getKboMinSalaryBillion(faCycleSeason);
    const prevAnnualSalBeforeSign = Math.max(
      minFaSal,
      p.contract.currency === 'KRW' && (p.contract.annualSalary ?? 0) > 0
        ? p.contract.annualSalary
        : (p.previousAnnualSalary ?? 0) > 0
        ? p.previousAnnualSalary!
        : 1.0
    );
    p.previousAnnualSalary = prevAnnualSalBeforeSign;
    const signDateIso = getCurrentCareerDate(next).isoDate || `${next.season}-11-24`;
    p.teamId = next.playerTeamId;
    p.formerTeamId = undefined;
    if (!isOwnFormerFa) {
      p.clubTenureSeasons = 1;
      p.isOneClubMan = false;
      p.franchiseLongTermSigned = false;
      p.acquiredSeason = faCycleSeason;
      p.acquisitionInfo = {
        type: 'FA/트레이드',
        draftYear: p.acquisitionInfo?.draftYear,
        label: isReleasedFreeAgent
          ? `${faCycleSeason} 자유계약 영입`
          : `${faCycleSeason} 외부 FA 이적 (${KBO_TEAMS[fromTeam].shortName}→${KBO_TEAMS[next.playerTeamId].shortName})`,
      };
      appendPlayerTeamHistoryInPlace(
        p,
        next.playerTeamId,
        faCycleSeason,
        isReleasedFreeAgent
          ? `${faCycleSeason} 방출 자유계약 영입`
          : `${faCycleSeason} FA 이적 (${listing.grade}등급)`,
        {
          transferDate: signDateIso,
          moveType: isReleasedFreeAgent ? '자유계약 영입' : 'FA 이적',
          fromTeamId: fromTeam,
        }
      );
    } else if (p.careerTeamHistory && p.careerTeamHistory.length > 0) {
      const lastHist = p.careerTeamHistory[p.careerTeamHistory.length - 1];
      if (lastHist.teamId !== next.playerTeamId || lastHist.toSeason !== undefined) {
        appendPlayerTeamHistoryInPlace(
          p,
          next.playerTeamId,
          faCycleSeason,
          `${faCycleSeason} 원소속팀 FA 잔류 재계약`,
          {
            transferDate: signDateIso,
            moveType: 'FA 잔류',
            fromTeamId: fromTeam,
          }
        );
      }
    }
    p.releasedAfter2026 = undefined;
    p.releaseDate = undefined;
    p.releaseNote = undefined;
    if (isReleasedFreeAgent) {
      for (const u of next.unclaimedFreeAgents ?? []) {
        if (u.player.id === p.id && u.status !== '재계약완료') {
          u.status = '재계약완료';
          u.signedTeamId = next.playerTeamId;
          u.statusUpdatedDate = signDateIso;
          u.statusNote = `${KBO_TEAMS[next.playerTeamId].shortName} 자유계약 영입 완료`;
        }
      }
    }
    const faLimits = getKboFirstTeamRosterLimits(next);
    const curMy1st = Object.values(next.players).filter(
      (pl) => pl.teamId === next.playerTeamId && pl.rosterTier === '1군' && pl.id !== p.id
    );
    const faCan1st = curMy1st.length < faLimits.maxRegistered;
    p.rosterTier = faCan1st ? '1군' : '2군';
    p.gameDayActive =
      faCan1st &&
      !p.injury &&
      curMy1st.filter((pl) => pl.gameDayActive).length < faLimits.maxGameDayActive;
    p.signedAsFaSeason = faCycleSeason;
    if (!isReleasedFreeAgent) {
      p.faQualificationCount = getPriorFaQualificationCount(p, faCycleSeason) + 1;
    }
    resetPlayerDissatisfactionOnTransferInPlace(next, p, '트레이드');
    p.morale = '만족';
    const effectiveYears = structured
      ? Math.max(1, structured.annualSalariesByYear.length)
      : exactBreakdown.years;
    const userFaOptionTotal = structured
      ? Number(Math.max(0, structured.incentiveTotalBillion).toFixed(2))
      : exactBreakdown.optionTotalBillion;
    const userFaAnnualOption =
      userFaOptionTotal > 0
        ? Number((userFaOptionTotal / Math.max(1, effectiveYears)).toFixed(2))
        : undefined;
    const userFaOptionTarget =
      userFaOptionTotal > 0
        ? structured?.incentiveTarget ??
          (p.role === '투수'
            ? p.position === 'SP' || p.pitchRole === '선발'
              ? '시즌 130이닝 이상 또는 10승 달성'
              : '시즌 50경기 이상 또는 15홀드/세이브 달성'
            : '시즌 400타석 이상 또는 OPS 0.800 달성')
        : undefined;
    const structuredFirstYearSalary =
      structured && structured.annualSalariesByYear.length > 0
        ? structured.annualSalariesByYear[0]
        : exactBreakdown.annualSalaryBillion;
    const structuredTotalBillion = structured
      ? Number(
          (
            structured.annualSalariesByYear.reduce((a, b) => a + b, 0) +
            signingBonus +
            userFaOptionTotal
          ).toFixed(2)
        )
      : exactBreakdown.totalBillion;
    const structuredOptNote =
      structured && structured.optionType !== '없음'
        ? ` · ${structured.optionType} 1년 ${(structured.optionYearSalaryBillion ?? 0).toFixed(1)}억(바이아웃 ${(structured.optionBuyoutBillion ?? 0).toFixed(1)}억)`
        : '';
    p.contract = {
      status: '확정',
      currency: 'KRW',
      years: effectiveYears,
      yearsRemaining: effectiveYears,
      annualSalary: structuredFirstYearSalary,
      annualSalariesByYear: structured ? [...structured.annualSalariesByYear] : undefined,
      signingBonus,
      totalValue: structuredTotalBillion,
      startSeason: faCycleSeason,
      endSeason: faCycleSeason + effectiveYears - 1,
      isFAEligible: false,
      faGrade: listing.grade,
      optionType: structured ? structured.optionType : '없음',
      optionYearSalary:
        structured && structured.optionType !== '없음' ? structured.optionYearSalaryBillion : undefined,
      optionBuyoutBillion:
        structured && structured.optionType !== '없음' ? structured.optionBuyoutBillion : undefined,
      incentiveTarget: userFaOptionTarget,
      incentiveConditionCode:
        userFaOptionTotal > 0 ? structured?.incentiveConditionCode : undefined,
      incentiveTotalBillion: userFaOptionTotal > 0 ? userFaOptionTotal : undefined,
      incentiveBonusBillion: userFaAnnualOption,
      incentivePaid: false,
      optionBonusPaidBillion: 0,
      pendingExtension: undefined,
      note: isOwnFormerFa
        ? `${faCycleSeason} 원소속팀 FA 잔류 재계약 (${effectiveYears}년 총액 ${structuredTotalBillion.toFixed(1)}억 · 계약금 ${signingBonus.toFixed(2)}억/연봉 ${structuredFirstYearSalary.toFixed(2)}억/옵션 ${userFaOptionTotal.toFixed(2)}억${structuredOptNote})`
        : `${faCycleSeason} 외부 FA ${listing.grade}등급 영입 (${effectiveYears}년 총액 ${structuredTotalBillion.toFixed(1)}억 · 계약금 ${signingBonus.toFixed(2)}억/연봉 ${structuredFirstYearSalary.toFixed(2)}억/옵션 ${userFaOptionTotal.toFixed(2)}억${structuredOptNote})`,
    };
    p.salaryNegotiationStatus = '협상완료';
    p.demandedSalaryBillion = undefined;
    reassignNonConflictingUniformNumber(next, p, next.playerTeamId);
    // KBO 정식 등록선수 68명 정원 준수 (초과 시 비영입 2군 최하위 국내 자원 육성 전환)
    const userOfficialAfterFa = Object.values(next.players).filter(
      (pl) =>
        pl.teamId === next.playerTeamId &&
        (pl.rosterTier === '1군' || pl.rosterTier === '2군') &&
        !isMilitaryServing(pl.militaryStatus)
    );
    if (userOfficialAfterFa.length > 68) {
      const overflow = userOfficialAfterFa.length - 68;
      const trimCands = userOfficialAfterFa
        .filter((pl) => pl.rosterTier === '2군' && pl.category === '국내' && pl.id !== p.id)
        .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4));
      for (const dp of trimCands.slice(0, overflow)) {
        dp.rosterTier = '육성';
        dp.gameDayActive = false;
        reassignNonConflictingUniformNumber(next, dp, next.playerTeamId);
      }
    }

    const myTeamState = next.teams[next.playerTeamId];
    if (p.rosterTier === '1군') {
      if (p.role === '투수') {
        if (p.pitchRole === '선발' && myTeamState.rotationOrder.length < 5) {
          if (!myTeamState.rotationOrder.includes(p.id)) {
            myTeamState.rotationOrder.push(p.id);
          }
        } else if (!myTeamState.rotationOrder.includes(p.id) && !myTeamState.bullpenOrder.includes(p.id)) {
          myTeamState.bullpenOrder.push(p.id);
        }
      } else if (!myTeamState.lineupOrder.includes(p.id) && !myTeamState.benchOrder.includes(p.id)) {
        myTeamState.benchOrder.push(p.id);
      }
    }

    // Deduct signing bonus (+ C-grade cash compensation for external FA only)
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - upFrontCash).toFixed(2));
      next.finances.krwCashPaidBillion = Number((next.finances.krwCashPaidBillion + upFrontCash).toFixed(2));
      if (signingBonus > 0) {
        next.finances.signingBonusPaidBillion = Number(
          ((next.finances.signingBonusPaidBillion ?? 0) + signingBonus).toFixed(2)
        );
      }
      if (cComp > 0) {
        next.finances.compensationPaidBillion = Number(
          ((next.finances.compensationPaidBillion ?? 0) + cComp).toFixed(2)
        );
      }
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + upFrontCash).toFixed(2));
    } else {
      next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + upFrontCash).toFixed(2));
      if (upFrontCash > 0) {
        next.finances.obligations.push({
          id: `ob-contract-bonus-fa-${p.id}-${Date.now()}`,
          label: `${p.name} FA 계약금${cComp > 0 ? '·C등급 보상금' : ''} (${exactBreakdown.years}년 총액 ${exactBreakdown.totalBillion.toFixed(1)}억)`,
          currency: 'KRW',
          amount: upFrontCash,
          paidAmount: 0,
        });
      }
    }
    if (cComp > 0 && fromTeam !== next.playerTeamId) {
      adjustAiClubFinancesInPlace(next, fromTeam, cComp);
    }

    const today = getCurrentCareerDate(next).isoDate || `${next.season}-11-24`;
    if (exactBreakdown.totalBillion >= 40) {
      queueMediaInterviewInPlace(next, 'BIG_FA_SIGNING', {
        playerName: p.name,
        contractSummary: `${exactBreakdown.years}년 총 ${exactBreakdown.totalBillion.toFixed(1)}억 원`,
      });
    }
    if (isReleasedFreeAgent) {
      markReleasedPlayerSignedInPlace(next, p.id, next.playerTeamId, today);
    }
    const faSeasonRule = getKboFaCompensationRuleForSeason(faCycleSeason, listing.grade);
    let needsProtectionList = false;
    if (
      !isOwnFormerFa &&
      !isReleasedFreeAgent &&
      faSeasonRule.playerCompensationAllowed &&
      (listing.grade === 'A' || listing.grade === 'B')
    ) {
      next.pendingFaProtection = {
        signedPlayerId: p.id,
        signedPlayerName: p.name,
        fromTeamId: fromTeam,
        faGrade: listing.grade,
        protectionLimit: listing.grade === 'A' ? 20 : 25,
        protectedIds: [],
        cashCompBillion: Number((prevAnnualSalBeforeSign * faSeasonRule.cashWithPlayerRatio).toFixed(2)),
        previousAnnualSalaryBillion: prevAnnualSalBeforeSign,
        cashOnlyBillion: Number((prevAnnualSalBeforeSign * faSeasonRule.cashOnlyRatio).toFixed(2)),
        contractApprovedDate: today,
        submissionDeadlineDate: addDaysToIsoDate(today, 3),
      };
      needsProtectionList = true;
    }

    next.transactionLogs.unshift({
      id: `tx-extfa-${Date.now()}`,
      date: today,
      type: '계약',
      teamId: next.playerTeamId,
      summary: isOwnFormerFa
        ? `원소속 FA 재계약: ${p.name} (${exactBreakdown.years}년 총액 ${exactBreakdown.totalBillion.toFixed(1)}억 · 보상 없음)`
        : isReleasedFreeAgent
        ? `방출 자유계약 영입: ${p.name} (${exactBreakdown.years}년 총액 ${exactBreakdown.totalBillion.toFixed(1)}억 · 보상 없음)`
        : `외부 FA 영입(${listing.grade}등급): ${p.name} (${exactBreakdown.years}년 총액 ${exactBreakdown.totalBillion.toFixed(1)}억 · 원소속 ${fromTeam})`,
      detail: isOwnFormerFa
        ? 'FA 이탈 선수 원소속 구단 잔류 계약 완료'
        : isReleasedFreeAgent
        ? '방출 자유계약 선수 영입 완료 (보상금·보상선수 없음)'
        : needsProtectionList
        ? `보호선수 ${listing.protectionLimit}인 명단 제출 및 보상금 ${listing.cashCompBillion}억 원 정산 필요`
        : `C등급 보상금 ${listing.cashCompBillion}억 원 정산 완료 (보상선수 없음)`,
    });
    const isMegaDeal = exactBreakdown.totalBillion >= 70;
    pushNews(next, {
      date: today,
      category: '이적·계약',
      eventType: isMegaDeal ? 'MEGA_DEAL' : 'FA_SIGNING',
      importance: isMegaDeal ? 'special' : 'major',
      headline: isOwnFormerFa
        ? `[FA 재계약] ${KBO_TEAMS[next.playerTeamId].shortName}, ${p.name}과 ${exactBreakdown.years}년 ${exactBreakdown.totalBillion.toFixed(1)}억 잔류 합의`
        : `[외부 FA 계약] ${KBO_TEAMS[next.playerTeamId].shortName}, ${listing.grade}등급 ${p.name} ${exactBreakdown.years}년 ${exactBreakdown.totalBillion.toFixed(1)}억 영입`,
      body: isOwnFormerFa
        ? `FA 시장에 나왔던 ${p.name} 선수가 원소속팀 ${KBO_TEAMS[next.playerTeamId].name}와 잔류 계약을 체결했습니다.`
        : `${evalRes.reason} ${listing.compensationRule}`,
      teamId: next.playerTeamId,
      fromTeamId: fromTeam,
      toTeamId: next.playerTeamId,
      articleTeamId: next.playerTeamId,
      playerId: p.id,
      contractSummary: `${exactBreakdown.years}년 ${exactBreakdown.totalBillion.toFixed(1)}억 원`,
      isHighlight: true,
    });

    // FA 경쟁 입찰 즉시 마감 + 중복 계약 방지 + 전체 구단 영입 현황 기록
    markFaNegotiationSignedInPlace(
      next,
      p.id,
      next.playerTeamId,
      exactBreakdown.years,
      exactBreakdown.totalBillion,
      isOwnFormerFa,
      today,
      isReleasedFreeAgent
    );
    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `fa-${faCycleSeason}-${p.id}-${next.playerTeamId}`,
        season: faCycleSeason,
        date: today,
        category: 'FA',
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        previousTeamLabel: isOwnFormerFa
          ? `${KBO_TEAMS[fromTeam].shortName} (원소속 재계약)`
          : KBO_TEAMS[fromTeam].shortName,
        acquiringTeamId: next.playerTeamId,
        contractAmountLabel: `${exactBreakdown.years}년 ${exactBreakdown.totalBillion.toFixed(1)}억`,
        note: isOwnFormerFa
          ? '원소속 FA 잔류 계약'
          : `${listing.grade}등급 외부 FA 영입`,
      },
      { pushNewsAlert: false }
    );

    next.version = bumpVersion(next.version);
    next.updatedAt = new Date().toISOString();
    return {
      accepted: true,
      message: isOwnFormerFa
        ? `${p.name} 원소속팀 FA 잔류 재계약 완료 (${exactBreakdown.years}년 ${exactBreakdown.totalBillion.toFixed(1)}억 · 보상 없음)!`
        : isReleasedFreeAgent
        ? `${p.name} 방출 자유계약 영입 완료 (${exactBreakdown.years}년 ${exactBreakdown.totalBillion.toFixed(1)}억 · 보상 없음)!`
        : needsProtectionList
        ? `${p.name} FA 영입 확정! ${fromTeam} 구단에 제출할 보호선수 ${listing.protectionLimit}인 명단을 선택해 주세요.`
        : `${p.name} (C등급) FA 영입 완료 · 금전 보상 ${listing.cashCompBillion}억 원 정산됨.`,
      needsProtectionList,
    };
  });

  return {
    nextCareer,
    backupSnapshot,
    accepted: result.accepted,
    message: result.message,
    needsProtectionList: result.needsProtectionList,
  };
}

/**
 * 투타겸업(Two-Way) 선수의 현재 운용 역할(투수 ↔ 타자)을 전환합니다.
 * - 투구/타격 양면 시즌 성적과 세부 능력치를 모두 보존하며, 로테이션·라인업 충돌을 자동 정리합니다.
 */
export function switchTwoWayPlayerRole(career: CareerSave, playerId: string): CareerSave {
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  if (!p || !p.isTwoWay) return career;

  const team = next.teams[p.teamId];
  const prevRole = p.role;
  const prevPos = p.position;
  const nextRole = prevRole === '투수' ? '타자' : '투수';
  const isPitcherPosition = (pos?: Position): boolean => pos === 'SP' || pos === 'RP' || pos === 'CL';
  const nextPos: Position =
    nextRole === '투수'
      ? isPitcherPosition(p.twoWaySecondaryPosition)
        ? p.twoWaySecondaryPosition!
        : 'SP'
      : p.twoWaySecondaryPosition && !isPitcherPosition(p.twoWaySecondaryPosition)
        ? p.twoWaySecondaryPosition
        : 'RF';

  const prevStats = p.stats;
  const nextStats =
    p.twoWayAltStats &&
    ((nextRole === '타자' && 'AB' in p.twoWayAltStats) ||
      (nextRole === '투수' && 'outs' in p.twoWayAltStats))
      ? p.twoWayAltStats
      : nextRole === '타자'
        ? emptyBatterStats(false)
        : emptyPitcherStats(false);

  // 포스트시즌 기록도 역할 전환에 맞춰 안전하게 스왑 (타자/투수 구조 불일치 NaN 방지)
  const prevPsStats = p.postseasonStats;
  const nextPsStats =
    p.twoWayAltPostseasonStats &&
    ((nextRole === '타자' && 'AB' in p.twoWayAltPostseasonStats) ||
      (nextRole === '투수' && 'outs' in p.twoWayAltPostseasonStats))
      ? p.twoWayAltPostseasonStats
      : nextRole === '타자'
        ? emptyBatterStats(false)
        : emptyPitcherStats(false);

  // 투구·타격 통산 기록도 역할 전환에 맞춰 안전하게 스왑 (기존 세이브 NaN/불일치 데이터 자동 복구)
  const prevBatCareer = isCareerBatterStatsObj(p.careerStats)
    ? sanitizeCareerBatterStats(p.careerStats)
    : isCareerBatterStatsObj(p.twoWayAltCareerStats)
      ? sanitizeCareerBatterStats(p.twoWayAltCareerStats)
      : createEmptyCareerBatterStats();
  const prevPitCareer = isCareerPitcherStatsObj(p.careerStats)
    ? sanitizeCareerPitcherStats(p.careerStats)
    : isCareerPitcherStatsObj(p.twoWayAltCareerStats)
      ? sanitizeCareerPitcherStats(p.twoWayAltCareerStats)
      : createEmptyCareerPitcherStats();
  const prevHist = p.historicalSeasons;
  const prevAltHist = p.twoWayAltHistoricalSeasons;

  p.role = nextRole;
  p.position = nextPos;
  p.twoWaySecondaryPosition = prevPos;
  p.twoWayAltStats = prevStats;
  p.stats = nextStats;
  p.twoWayAltPostseasonStats = prevPsStats;
  p.postseasonStats = nextPsStats;
  if (prevHist || prevAltHist) {
    p.historicalSeasons = prevAltHist ?? [];
    p.twoWayAltHistoricalSeasons = prevHist ?? [];
  }
  if (nextRole === '타자') {
    p.careerStats = prevBatCareer;
    p.twoWayAltCareerStats = prevPitCareer;
  } else {
    p.careerStats = prevPitCareer;
    p.twoWayAltCareerStats = prevBatCareer;
  }

  if (nextRole === '투수') {
    const wantsStarter = nextPos === 'SP' || p.pitchRole === '선발';
    p.pitchRole = wantsStarter
      ? '선발'
      : nextPos === 'CL'
        ? '마무리'
        : p.pitchRole ?? '중간계투';
    if (wantsStarter) {
      p.pitchRoleLockedByUser = undefined;
    }
    if (team) {
      team.lineupOrder = team.lineupOrder.filter((id) => id !== playerId);
      team.benchOrder = team.benchOrder.filter((id) => id !== playerId);
      delete team.lineupPositions[playerId];
      if (p.rosterTier === '1군') {
        if (!p.injury && !p.gameDayActive) {
          const limits = getKboFirstTeamRosterLimits(next);
          const activeCnt = Object.values(next.players).filter(
            (x) => x.teamId === p.teamId && x.rosterTier === '1군' && x.gameDayActive
          ).length;
          if (activeCnt < limits.maxGameDayActive) {
            p.gameDayActive = true;
          }
        }
        if (wantsStarter) {
          team.bullpenOrder = team.bullpenOrder.filter((id) => id !== playerId);
          if (!team.rotationOrder.includes(playerId)) {
            const prevRot = [...team.rotationOrder];
            const prevNormIdx =
              prevRot.length > 0
                ? (((team.nextStarterIdx ?? 0) % prevRot.length) + prevRot.length) % prevRot.length
                : 0;
            const prevNextStarterId = prevRot[prevNormIdx];

            if (team.rotationOrder.length < 5) {
              team.rotationOrder.push(playerId);
            } else {
              // 기존 5인(또는 6인) 로테이션이 가득 차 있으면:
              // - AUTO_DUAL 모드이고 5인 체제이며 기존 5선발이 모두 확실히 강하면 6선발로 합류
              // - 그 외(MANUAL 투수 전환 또는 기존 최약체 선발 대비 경쟁력 충분)에는 최약체 선발을 불펜(롱릴리프)으로 내리고 즉시 선발 로테이션에 편입
              const nonTwoWaySlots = team.rotationOrder
                .map((id, idx) => ({ id, idx, pl: next.players[id] }))
                .filter((x) => x.pl && !x.pl.isTwoWay);
              const candidateSlots =
                nonTwoWaySlots.length > 0
                  ? nonTwoWaySlots
                  : team.rotationOrder.map((id, idx) => ({ id, idx, pl: next.players[id] }));
              const weakest = [...candidateSlots].sort(
                (a, b) => (a.pl?.ability ?? 99) - (b.pl?.ability ?? 99)
              )[0];

              if (
                isTwoWayAutoDual(p) &&
                team.rotationOrder.length < 6 &&
                weakest?.pl &&
                weakest.pl.ability > p.ability + 3
              ) {
                team.rotationOrder.push(playerId);
              } else if (weakest) {
                const displaced = next.players[weakest.id];
                team.rotationOrder[weakest.idx] = playerId;
                if (displaced) {
                  displaced.pitchRole = '롱릴리프';
                  if (!team.bullpenOrder.includes(displaced.id)) {
                    team.bullpenOrder.push(displaced.id);
                  }
                }
              } else {
                team.rotationOrder.push(playerId);
              }
            }

            if (team.rotationOrder.length > 0) {
              const keptIdx = prevNextStarterId ? team.rotationOrder.indexOf(prevNextStarterId) : -1;
              team.nextStarterIdx =
                keptIdx >= 0 ? keptIdx : prevNormIdx % team.rotationOrder.length;
            }
          }
        } else if (!team.rotationOrder.includes(playerId) && !team.bullpenOrder.includes(playerId)) {
          team.bullpenOrder.push(playerId);
        }
      }
      reconcileTeamLineupPositionsInPlace(next, p.teamId);
    }
  } else {
    p.pitchRole = undefined;
    if (team) {
      const prevRot = [...team.rotationOrder];
      const prevNormIdx =
        prevRot.length > 0
          ? (((team.nextStarterIdx ?? 0) % prevRot.length) + prevRot.length) % prevRot.length
          : 0;
      const prevNextStarterId = prevRot[prevNormIdx];
      team.rotationOrder = team.rotationOrder.filter((id) => id !== playerId);
      team.bullpenOrder = team.bullpenOrder.filter((id) => id !== playerId);
      if (team.rotationOrder.length > 0) {
        const keptIdx = prevNextStarterId ? team.rotationOrder.indexOf(prevNextStarterId) : -1;
        team.nextStarterIdx = keptIdx >= 0 ? keptIdx : prevNormIdx % team.rotationOrder.length;
      } else {
        team.nextStarterIdx = 0;
      }
      if (p.rosterTier === '1군' && !team.lineupOrder.includes(playerId) && !team.benchOrder.includes(playerId)) {
        team.benchOrder.push(playerId);
      }
      reconcileTeamLineupPositionsInPlace(next, p.teamId);
    }
  }

  ensurePlayerOotpRatingsInPlace(p);
  // 전환된 역할(투수↔타자)에 맞춰 v18Ratings·타격프로필·구종 레거시 필드 즉시 동기화
  syncLegacyRatingsFromOotpInPlace(p, true);
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 투타겸업 선수의 오타니식 자동 동시 투타겸업(AUTO_DUAL) ↔ 수동 단일 역할(MANUAL) 모드를 전환합니다.
 * - AUTO_DUAL 활성화 시: 1군 등록 상태에서 선발 등판일엔 투수(SP)+지명타자(DH) 동시 출전(오타니 룰),
 *   비등판일엔 라인업에 배치한 경우에만 타자로 출전하며 투구·타격 양면 성적이 동시에 누적됩니다.
 */
export function toggleTwoWayAutoDualMode(career: CareerSave, playerId: string): CareerSave {
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  if (!p || !p.isTwoWay) return career;

  const currentlyAuto = isTwoWayAutoDual(p);
  p.twoWayMode = currentlyAuto ? 'MANUAL' : 'AUTO_DUAL';

  const team = next.teams[p.teamId];
  if (p.twoWayMode === 'AUTO_DUAL') {
    ensurePlayerOotpRatingsInPlace(p);
    // 양면 시즌 성적 컨테이너 정합성 보장
    if (p.role === '투수' && (!p.twoWayAltStats || !('AB' in p.twoWayAltStats))) {
      p.twoWayAltStats = emptyBatterStats(false);
    } else if (p.role === '타자' && (!p.twoWayAltStats || !('outs' in p.twoWayAltStats))) {
      p.twoWayAltStats = emptyPitcherStats(false);
    }
    if (team && p.rosterTier === '1군') {
      if (
        p.role === '투수' &&
        (p.position === 'SP' || p.twoWaySecondaryPosition === 'SP' || p.pitchRole === '선발') &&
        !team.rotationOrder.includes(p.id) &&
        team.rotationOrder.length < 6
      ) {
        team.bullpenOrder = team.bullpenOrder.filter((id) => id !== p.id);
        team.rotationOrder.push(p.id);
        p.pitchRole = '선발';
        if (!p.injury && !p.gameDayActive) {
          const limits = getKboFirstTeamRosterLimits(next);
          const activeCnt = Object.values(next.players).filter(
            (x) => x.teamId === p.teamId && x.rosterTier === '1군' && x.gameDayActive
          ).length;
          if (activeCnt < limits.maxGameDayActive) p.gameDayActive = true;
        }
      }
    }
  } else if (
    team &&
    p.rosterTier === '1군' &&
    p.role === '투수' &&
    p.position === 'SP' &&
    !team.rotationOrder.includes(p.id) &&
    team.rotationOrder.length < 6
  ) {
    // MANUAL 투수 전환 시 1군 SP 투타겸업 선수가 불펜에 고립되지 않도록 선발 로테이션 편입 보장 (6인 만석 시 불펜 잔류)
    team.bullpenOrder = team.bullpenOrder.filter((id) => id !== p.id);
    team.rotationOrder.push(p.id);
    p.pitchRole = '선발';
    if (!p.injury && !p.gameDayActive) {
      const limits = getKboFirstTeamRosterLimits(next);
      const activeCnt = Object.values(next.players).filter(
        (x) => x.teamId === p.teamId && x.rosterTier === '1군' && x.gameDayActive
      ).length;
      if (activeCnt < limits.maxGameDayActive) p.gameDayActive = true;
    }
  }

  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 사용자 구단 1군 정원(등록 30·출장 28 / 9월 확대 등록 34·출장 32) + KBO 정식 등록선수 정원(68인) + 5선발·2포수 체제 1클릭 자동 정비
 * - 사용자가 직접 클릭할 때만 실행되며, 임의로 날짜를 경과시키지 않습니다.
 */
export function autoRebalanceUserClubRoster(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave; summary: string } {
  const backupSnapshot = career;
  const next: CareerSave = cloneCareerState(career);
  const tid = next.playerTeamId;
  const t = next.teams[tid];
  const dateIso = getCurrentCareerDate(next).isoDate;
  const limits = getKboFirstTeamRosterLimits(next);
  const targetFirstCap = limits.targetStandardCap;
  const targetPitchers = limits.isExpandedPeriod ? 17 : 15;
  const foreignLimits = getTeamForeignQuotaLimits(next, tid, getActiveKboRuleModifiers(next).asiaQuotaLimit);
  // 2군 외국인·아시아쿼터 콜업이 1군 보유 한도를 넘지 않도록 확인
  const fitsForeignCap = (c: Player): boolean => {
    if (c.category === '국내') return true;
    const same = Object.values(next.players).filter(
      (x) => x.teamId === tid && x.rosterTier === '1군' && x.category === c.category
    );
    if (c.category === '아시아쿼터') return same.length < foreignLimits.maxAsiaQuota;
    const extra = foreignLimits.maxRegular >= 4 ? 1 : 0;
    return (
      same.length < foreignLimits.maxRegular &&
      same.filter((x) => x.role === c.role).length < (c.role === '투수' ? 2 : 1) + extra
    );
  };

  const getActiveFirst = () =>
    Object.values(next.players).filter(
      (p) =>
        p.teamId === tid &&
        p.rosterTier === '1군' &&
        !isMilitaryServing(p.militaryStatus)
    );

  let calledUp = 0;
  let demotedTo2nd = 0;
  let movedToDev = 0;

  // 1) 1군 정원 초과 시 비주전 하위 자원부터 2군 조정 (주전 9인·5선발·마무리·셋업맨·2포수 보호)
  let trimGuard = 0;
  while (trimGuard < 24) {
    trimGuard++;
    const act = getActiveFirst();
    if (act.length <= targetFirstCap) break;
    const actBat = act.filter((p) => p.role === '타자');
    const actPit = act.filter((p) => p.role === '투수');
    const preferPit = actPit.length > targetPitchers || (actBat.length <= targetFirstCap - targetPitchers - 1 && actPit.length > 11);
    const protectedIds = new Set<string>([...t.lineupOrder, ...t.rotationOrder]);
    const firstCatchers = actBat.filter((p) => p.position === 'C').sort((a, b) => b.ability - a.ability);
    for (const fc of firstCatchers.slice(0, 2)) protectedIds.add(fc.id);

    const pickDemote = (pool: Player[]) =>
      pool
        .filter(
          (p) =>
            !protectedIds.has(p.id) &&
            p.pitchRole !== '마무리' &&
            p.pitchRole !== '셋업맨'
        )
        .sort((a, b) => {
          const forA = a.category !== '국내' ? 20 : 0;
          const forB = b.category !== '국내' ? 20 : 0;
          return a.ability + forA - (b.ability + forB);
        })[0];

    const demote =
      (preferPit ? pickDemote(actPit) : pickDemote(actBat)) ??
      (preferPit ? pickDemote(actBat) : pickDemote(actPit));
    if (!demote) break;
    demote.rosterTier = '2군';
    demote.gameDayActive = false;
    t.benchOrder = t.benchOrder.filter((id) => id !== demote.id);
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== demote.id);
    demotedTo2nd++;
  }

  // 2) 1군 정원 미달 시 2군 건강한 상위 자원 콜업 (5선발·2포수 우선 확보)
  let fillGuard = 0;
  while (fillGuard < 20) {
    fillGuard++;
    const act = getActiveFirst();
    if (act.length >= targetFirstCap) break;
    const actPit = act.filter((p) => p.role === '투수').length;
    const actCatchers = act.filter((p) => p.role === '타자' && p.position === 'C').length;
    const needCatcher = actCatchers < 2;
    const wantRole: '투수' | '타자' =
      needCatcher ? '타자' : actPit < targetPitchers ? '투수' : '타자';

    const pool2 = Object.values(next.players).filter(
      (p) =>
        p.teamId === tid &&
        p.rosterTier === '2군' &&
        !p.injury &&
        !isMilitaryServing(p.militaryStatus) &&
        !p.overseasTrainingLocation &&
        fitsForeignCap(p)
    );
    const callup =
      (needCatcher
        ? pool2
            .filter((p) => p.role === '타자' && p.position === 'C' && p.ability >= 52)
            .sort((a, b) => b.ability - a.ability)[0]
        : undefined) ??
      pool2.filter((p) => p.role === wantRole).sort((a, b) => b.ability - a.ability)[0] ??
      pool2.sort((a, b) => b.ability - a.ability)[0];

    if (!callup) break;
    callup.rosterTier = '1군';
    callup.gameDayActive = true;
    if (callup.role === '투수') {
      if (t.rotationOrder.length < 5 && (callup.position === 'SP' || callup.pitchRole === '선발')) {
        callup.pitchRole = '선발';
        if (!t.rotationOrder.includes(callup.id)) t.rotationOrder.push(callup.id);
      } else if (!t.rotationOrder.includes(callup.id) && !t.bullpenOrder.includes(callup.id)) {
        if (callup.pitchRole === '선발') callup.pitchRole = '롱릴리프';
        t.bullpenOrder.push(callup.id);
      }
    } else if (!t.lineupOrder.includes(callup.id) && !t.benchOrder.includes(callup.id)) {
      t.benchOrder.push(callup.id);
    }
    calledUp++;
  }

  // 3) KBO 정식 등록선수 68명 정원 초과 시 상무 복무자 제외 2군 최하위 국내 자원을 육성선수로 자동 전환
  const officialPlayers = Object.values(next.players).filter(
    (p) =>
      p.teamId === tid &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      !isMilitaryServing(p.militaryStatus)
  );
  if (officialPlayers.length > 68) {
    const overflow = officialPlayers.length - 68;
    const devCandidates = officialPlayers
      .filter(
        (p) =>
          p.rosterTier === '2군' &&
          p.category === '국내' &&
          !isMilitaryServing(p.militaryStatus) &&
          !p.overseasTrainingLocation
      )
      .sort((a, b) => a.ability - b.ability || a.potential - b.potential);
    for (let i = 0; i < Math.min(overflow, devCandidates.length); i++) {
      devCandidates[i].rosterTier = '육성';
      devCandidates[i].gameDayActive = false;
      reassignNonConflictingUniformNumber(next, devCandidates[i], tid);
      movedToDev++;
    }
  }

  // 4) 선발 타순·9포지션 유일성·주장 대행 및 불펜 보직 정합성 정비
  syncActingCaptainInPlace(next, tid);
  assignTeamBullpenRolesInPlace(next, tid, { forceReassign: false });
  reconcileTeamLineupPositionsInPlace(next, tid);
  // 5) 등록 인원 중 당일 출장 명단을 출장 정원(정규 28명)에 맞게 확정
  normalizeGameDayActiveInPlace(next, tid, {
    fill: true,
    dateIso,
    isUnavailable: (p) => isPlayerOnNationalTeamDuty(p, next.gamesPlayed),
  });
  deduplicateAllTeamsUniformNumbersInPlace(next.players, buildExtraRetiredUniformMap(next));

  const finalFirst = getActiveFirst().length;
  const finalActive = getActiveFirst().filter((p) => p.gameDayActive).length;
  const injuredFirst = getActiveFirst().filter((p) => p.injury).length;
  const injuredNote =
    finalActive < limits.maxGameDayActive && injuredFirst > 0 ? ` (1군 부상 ${injuredFirst}명 출장 불가)` : '';
  const finalOfficial = Object.values(next.players).filter(
    (p) =>
      p.teamId === tid &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      !isMilitaryServing(p.militaryStatus)
  ).length;

  const summary = `로스터 자동 정비 완료 — 1군 등록 ${finalFirst}/${targetFirstCap}명 · 당일 출장 ${finalActive}/${limits.maxGameDayActive}명${injuredNote} · 정식 ${finalOfficial}/68명 (콜업 ${calledUp} · 2군조정 ${demotedTo2nd} · 육성전환 ${movedToDev})`;
  next.transactionLogs.unshift({
    id: `tx-autorebalance-${Date.now()}`,
    date: dateIso,
    type: '엔트리',
    teamId: tid,
    summary,
  });
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, summary };
}


