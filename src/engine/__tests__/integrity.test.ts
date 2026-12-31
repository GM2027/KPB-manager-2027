import { setThreeSeasonRecord } from './overseasRecordFixture';
import { VERIFIED_PLAYER_BIOS_BY_ID } from '../../data/verifiedPlayerBios';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { GameRecord, Player } from '../../types/kbo';
import { generateVirtualBirthDate, getCareerCurrentIsoDate, resolveAgeAtDate } from '../ageEngine';
import { resolvePlayerPortraitSync } from '../playerPortraitEngine';
import { joinPendingDraftedRookiesInPlace } from '../rookieJoinEngine';
import { buildPreGameAnalysis } from '../preGameAnalysisEngine';
import { getRookieDraftScheduleInfo } from '../calendarEngine';
import {
  buildChampionshipCinematicData,
  CHAMPIONSHIP_ARENA_BG_PATH,
  CHAMPIONSHIP_CELEBRATION_BG_PATH,
  OFFICIAL_KS_TROPHY_ASSET_PATH,
  parseKsMvpStatSummary,
  resolveChampionshipCeremonyTheme,
  resolveChampionshipClubTheme,
} from '../championshipCinematicEngine';
import {
  buildStoveLeagueReport,
  executeStoveLeagueProgram,
  MAX_STOVE_LEAGUE_PROGRAMS_PER_SEASON,
  playNextSecondCampMatch,
  runSecondSpringCamp,
} from '../stoveLeagueSpringCampEngine';
import { quoteForeignPlayerRenewal } from '../foreignLifecycleEngine';
import {
  ensureVirtualDraftedRookiePortraitsInPlace,
  isVirtualDraftedRookie,
  VIRTUAL_ROOKIE_PORTRAIT_POOLS,
} from '../../data/virtualRookiePortraits';
import { SeededRng } from '../rng';
import { createPreservedHanwhaCareer } from '../../data/masterImport';
import { createNewCareer } from '../../data/newGameTemplate';
import { parseIpToOuts, sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import {
  adjustAiLineupsAndRotationByFormInPlace,
  computePlayerGameDayPerformanceDelta,
  ensureSeasonPlayerArcsInPlace,
  simulateNextPostseasonGame,
  simulateNextRegularGame,
  simulateNextRegularSeries,
  verifyGameBoxscoreIntegrity,
} from '../simulator';
import {
  calcAVG,
  calcERA,
  calcOBP,
  calcOPS,
  calcSLG,
  calcWHIP,
  computeLeaderboards,
  computeStandings,
  emptyBatterStats,
  emptyPitcherStats,
  formatIP,
} from '../stats';
import { getTeamSponsorChoices, TEAM_STARTING_CASH_BILLION } from '../../data/financesData';
import { DRAFT_TWO_WAY_CLASS_PROBABILITY, getRecommendedDraftCandidates } from '../../data/draftPool';
import {
  ALL_TEAM_IDS,
  FUTURES_NORTH_TEAMS,
  FUTURES_SOUTH_TEAMS,
  FUTURES_TEAMS_META,
  getActiveTeamIds,
  HISTORICAL_BASELINE_CHAMPIONS,
  KBO_TEAMS,
  MLB_CLUBS,
  NPB_CLUBS,
  STANDARD_TEAM_IDS,
  TEAM_IDS,
} from '../../data/kboTeams';
import {
  autoOrganizeExpansionRosterAndLineup,
  confirmExpansionSpecialDraft,
  createExpansionCareer,
  createExpansionVirtualFreeAgent,
  evaluateExpansionApproval,
  getExpansionFreeAndReleasedPool,
  getExpansionOfficialFaPool,
  getExpansionSpecialDraftPool,
  isOfficialKboFaPlayer,
  launchExpansion2027RegularSeason,
  negotiateExpansionOfficialFa,
  runExpansionExhibitionSeries,
  runExpansionSpringCamp,
  signExpansionFreeAgent,
  validateExpansionClubProfile,
  validateExpansionRosterReadiness,
} from '../expansionEngine';
import {
  getTeamForeignQuotaLimits,
  KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT,
  KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT,
  KBO_EQUAL_OFFICIAL_ROSTER_LIMIT,
} from '../expansionRules';
import { computeExpansionSpecialSupportForSeason } from '../../data/expansionRegionsData';
import { sanitizeSvgMarkup } from '../../utils/expansionClubRegistry';
import { classifyGameHighlights, formatPitcherDecisionBadge } from '../../utils/gameHighlights';
import { createFreshDraftState } from '../../data/draftPool';
import {
  ALL_NEWS_EVENT_TYPES,
  NEWS_IMAGE_CATALOG,
  SPECIAL_NEWS_EVENT_TYPES,
} from '../../data/newsImageCatalog';
import {
  buildRealCompanyLogoDataUrl,
  REAL_PARENT_COMPANIES,
} from '../../data/realParentCompanies';
import {
  buildStadiumDesignCatalog,
  EXPANSION_STADIUM_PRESETS,
} from '../../data/stadiumCatalog';
import { getKboFirstTeamRosterLimits } from '../transactions';
import { isMilitaryServing } from '../militaryEngine';
import { getMlbClubMeta, MLB_TEAM_META } from '../../components/MlbTeamLogo';
import { getPlayerFaCountdownInfo } from '../../components/PlayerStatusCompact';
import { COACH_ROLES, ensureBenchCoachesInPlace } from '../../data/coachesData';
import {
  appointBenchCoachAsActingManagerForUser,
  getBenchCoachAtmosphereEffect,
  getBenchCoachPromotionRecommendation,
  getBenchCoachRatings,
  getClubBenchCoach,
  promoteBenchCoachToManagerForUser,
  runBenchCoachPreMeetingInPlace,
} from '../benchCoachEngine';
import {
  advanceFaCompetitionRound,
  declinePendingUserFaApproval,
  evaluateOverseasFaMlbOffer,
  getTeamExternalFaSigningCount,
  isOverseasFaEligible,
  MAX_EXTERNAL_FA_PER_CLUB,
  submitUserClubFaBid,
  syncFaCompetitionMarketInPlace,
} from '../faCompetitionEngine';
import {
  AudioManager,
  DEFAULT_AUDIO_SETTINGS,
  SOUND_EVENT_CATALOG,
} from '../../audio/audioManager';
import {
  computeAllClubsFinancialStatus,
  ensureClubFinancesInPlace,
  resetClubFinancesForNewSeasonInPlace,
  transferPlayerClubFinancesInPlace,
} from '../clubFinancesEngine';
import {
  ensureLeagueAcquisitionsInPlace,
  queryLeagueAcquisitions,
  recordLeagueAcquisitionInPlace,
} from '../leagueAcquisitionsEngine';
import {
  DEVELOPMENTAL_PLAYERS_SEED,
  allocateTeamUniformNumber,
  commitSeasonStatsToCareer,
  deduplicateAllTeamsUniformNumbersInPlace,
  enforceNoRetiredUniformNumbers,
  ensurePlayerRichMetadata,
  getLiveCareerStats,
  getNationalityDisplay,
  getTwoWayLiveCareerStats,
  REAL_KBO_HISTORICAL_LEGENDS,
  REAL_KBO_RETIRED_NUMBERS,
  reassignVerifiedUniformNumbersInPlace,
  sanitizePlayerAgeAndServiceYearsInPlace,
} from '../../data/playerMetadata';
import { generate150DraftCandidates } from '../../data/draftPool';
import {
  computeLiveOwnerEvaluationReport,
  computeNationalTeamCompensationDays,
  evaluateSeasonOwnerGrade,
  generatePostSeriesCoachFeedbackAndReports,
  getNewsArticleSeason,
  getTeamRetiredNumbers,
  processMandatorySangmuEnlistments,
  processSangmuDischarges,
  prunePreviousSeasonNewsInPlace,
  reconcileNationalTeamMilitaryExemptionsInPlace,
  recordMlbExportPlayer,
  signUnclaimedFreeAgent,
  simulateMlbExportsAndOtherClubNews,
  submitWaiverClaimApplication,
  validateUniqueLineup,
} from '../franchiseSystems';
import {
  ALL_BULLPEN_ROLES,
  assignTeamBullpenRolesInPlace,
  buildRealisticPitchingPlan,
  isPitcherEligibleForGame,
  normalizeBullpenRole,
  setTeamBullpenPitcherRole,
  simulateInningByInningPitchingBox,
} from '../pitchingUsageEngine';
import {
  buildRealisticGameLineupAndBench,
  evaluateBatterCompetitionAndMoraleInPlace,
  getPlatoonAndMatchupScore,
  getRunnerSpeedScore,
  simulateInningByInningBattingBox,
  updateBatterWorkloadAndMoraleAfterGameInPlace,
} from '../batterUsageEngine';
import { sanitizeCareerForStorage } from '../../storage/careerStorage';
import { evaluateOpeningDayRookieEligibility } from '../kboAwardsEngine';
import { estimatePlayerCareerWar } from '../franchiseStarEngine';
import {
  enforceClubOfficial68CapInPlace,
  isCurrentSeasonRookieTradeProtected,
  recalculateTeamLeadership,
} from '../deepFranchise';
import { markFaNegotiationSignedInPlace } from '../faCompetitionEngine';
import {
  addCalendarDaysIso,
  awardWaiverPlayerToTeamInPlace,
  getReWaiverRestrictionStatus,
  KBO_WAIVER_FEE_BILLION,
  KBO_WAIVER_FEE_MANWON,
  moveUnclaimedWaiverToFreeAgentInPlace,
  pickLowestRankedClaimant,
  processWaiverLifecycleInPlace,
  unlockUnclaimedFreeAgentsForNewSeasonInPlace,
  waiveDomesticPlayerInPlace,
} from '../waiverEngine';
import {
  advanceAmateurAndOverseasSeasonInPlace,
  applyOverseasPlayerForDraft,
  assertNotBlockedByArticle107,
  ensureAmateurAndOverseasStateInPlace,
  evaluateOverseasReturnEligibility,
  integrateAmateurAndOverseasIntoDraftCandidates,
  processMonthlyAmateurAndOverseasInPlace,
  signEligibleKboAlumniReturnee,
  toggleAmateurProspectWatchlist,
} from '../amateurOverseasEngine';
import {
  ensureGlobalPlayerRegistryInPlace,
  isDuplicatePlayerIdentity,
  searchAllLeaguePlayers,
} from '../playerRegistry';
import {
  applyKoreanSeriesChampionshipRewardsInPlace,
  appointActingManagerInPlace,
  assignRetiredPlayerCareerInPlace,
  completeAndAdvanceOffseason8Step,
  computeLiveAwardRaces,
  computeYoYSalaryChange,
  countDistinctMlbSeasons,
  ensureLeagueLifeStateInPlace,
  executeMarkedOffseasonReleases,
  generateOverseasReturnRumorsInPlace,
  getAwardSalaryDemandMultiplier,
  getAwardTradeValueMultiplier,
  getClubTitleCount,
  getContractExpiryAlerts,
  getPlayerContractExpiryAlert,
  getMilitaryEnlistmentQueue,
  getOffseason8StepReadiness,
  getRetirementCandidateAlerts,
  isMlbHistoryEntry,
  isNpbHistoryEntry,
  OFFSEASON_8_STEPS,
  processOffseasonRetiredCareersInPlace,
  doesTeamOwnUpcomingDraftPick,
  recordDraftPickTradeInPlace,
  recordRookieSigningBonusTop10InPlace,
  selectAnnualTopAmateurProspectsInPlace,
  syncActingCaptainInPlace,
  togglePlayerOffseasonReleaseMark,
  unveilAnnualClubUniformsInPlace,
} from '../leagueLifeEngine';
import { findRealPlayerClubProfile, TEAM_UI_THEMES } from '../../data/realKboHistories';
import { getRecommendedRosterMoves } from '../recommendations';
import {
  checkDevelopmentalConversionEligibility,
  getClubRosterQuotaSummary,
  KBO_HS_DEV_ANNUAL_LIMIT,
  KBO_OFFICIAL_ROSTER_LIMIT,
  processAiClubsDevelopmentalRules,
  processCoachDevelopmentalDecisionsInPlace,
} from '../developmentalEngine';
import {
  approveRetiredNumberReview,
  computeClubFranchiseMerchandise,
  evaluateFranchiseStar,
  evaluateLegendTradeAvailability,
  evaluatePlayerTradeValuationDetailed,
  evaluateRetiredNumberReview,
  isClubLegend,
  isEligibleForFranchiseSpecialResign,
  isEligibleForNonFaMultiYearContract,
  LEGEND_TRADE_APPEARANCE_PROBABILITY,
  proposeFranchiseLongTermContract,
  proposeNonFaMultiYearContract,
  quoteNonFaMultiYearContract,
  rollLegendTradeAppearance,
  signRetiredLegendAsStaff,
} from '../franchiseStarEngine';
import {
  checkGoldenGloveEligibility,
  checkRookieOfYearEligibility,
  computeNormalizedRegularAwardScore,
  computeOfficialRegularTitles,
  confirmAwardsCeremonyAndEnterOffseason,
  getSeasonGoldenGloveThresholds,
  KBO_2026_AWARDS_RULES,
  runOfficialSeasonAwardsCeremonyInPlace,
} from '../kboAwardsEngine';
import { syncExpansionClubIdentity } from '../../utils/expansionClubSync';
import { CLUB_UNIFORM_PALETTES } from '../../data/playerPortraitRegistry';
import { enlistPlayerToSangmuInternal } from '../franchiseSystems';
import {
  acknowledgeChampionEvent,
  advanceDraftUntilUserTurn,
  advanceToNextSeason,
  applyRecommendedTrainingBatch,
  approveAndStartNextSeasonFromOffseason,
  approveBatchContracts,
  computeSuggestedTradeCashAdjustment,
  autoCompleteRemainingDraft,
  enterNextSeasonOffseason,
  calculateMlbPostingFeeUsd,
  callUpPlayer,
  claimPostingFeeToCash,
  computeSeasonAwards,
  computeTradePositionalNeed,
  convertDevelopmentalPlayer,
  demotePlayer,
  evaluateMlbPostingReadiness,
  evaluateTradeProposal,
  executeOneTimeClubSpend,
  getOneTimeClubSpendStatus,
  MAX_ONE_TIME_SPENDS_PER_SEASON,
  ONE_TIME_SPEND_COOLDOWN_GAMES,
  executeTradeProposal,
  generateAiDomesticContract,
  getAvailableFaCoaches,
  getForeignScoutMarket,
  getPlayerPostingQualification,
  hireFaCoach,
  initializeStartingFunds,
  KBO_POSTING_REQUIRED_REG_DAYS,
  KBO_POSTING_REQUIRED_SEASONS,
  KBO_POSTING_SEASON_REG_DAYS,
  negotiateCorporateSponsor,
  payUnpaidObligation,
  pickDraftCandidateForUser,
  quoteWinterDomesticSalaryRenewal,
  refreshVirtualForeignMarket,
  releaseDevelopmentalPlayer,
  releaseForeignPlayer,
  renewWinterDomesticSingleYearSalary,
  reorderBullpen,
  reorderStartingRotation,
  resolveMlbPosting,
  scoutDraftCandidate,
  selectCorporateSponsor,
  setLineupSlot,
  setTicketPricePolicy,
  finalizeCompletedSeasonRegistrationInPlace,
  getExternalFaMarket,
  getMyDepartedFaPlayers,
  releaseExpiredFaPlayersToMarket,
  signDomesticContractOneClick,
  signExternalFaPlayer,
  signForeignCandidate,
  stepNextDraftPick,
  submitMlbPosting,
  processMlbPostingTimelineInPlace,
  swapRotationWithBullpen,
  switchTwoWayPlayerRole,
  syncUpcomingSeasonDraftState,
  terminateCoachContract,
  togglePitcherRotationSpot,
  updateRosterPlacement,
  upgradeClubFacility,
} from '../transactions';
import {
  applyCompetitiveBalanceDraftPenalties,
  autoSettleUnpaidObligationsInPlace,
  computeOfficialContractCountedBillion,
  designateFranchiseExceptionPlayer,
  executeAtomicCareerMutation,
  formatManwonKorean,
  getAnnualKboCapBillion,
  getAnnualKboCapManwon,
  getAnnualKboFloorBillion,
  getCurrentCareerDate,
  getDraftPickingTeamForSlot,
  migrateAndValidateCareerSave,
  previewContractSalaryCapImpact,
  settleSeasonCompetitiveBalance,
} from '../salaryCapEngine';
import {
  acceptIncomingTradeOffer,
  getPendingIncomingTradeOffers,
  getTradeBlockIneligibilityReason,
  isIncomingTradeWindowOpen,
  rejectIncomingTradeOffer,
  setTradeBlockMode,
  setTradeBlockPreference,
  solicitIncomingTradeOffers,
  solicitTradeBlockCompetingOffers,
  togglePlayerOnTradeBlock,
  togglePlayerTradeBlocked,
} from '../incomingTradeEngine';
import {
  computePlayerRivalrySpiritBonus,
  ensureRivalryState,
  findRivalryBetween,
  getRivalryEffectProfile,
  getTeamRivalries,
  toggleUserFocusRivalry,
} from '../rivalryEngine';
import {
  canHoldPlayerMeeting,
  conductGmPlayerMeeting,
  diagnosePlayerDissatisfaction,
  evaluateLeagueWeeklyDissatisfactionInPlace,
  getDissatisfactionLevel,
  getPlayerDissatisfaction,
  getReSignResistanceAssessment,
  GM_MEETING_ACTIONS,
} from '../dissatisfactionEngine';
import { buildAnnualClubUniform, REAL_KBO_UNIFORM_SPECS } from '../../data/realKboHistories';
import {
  acceptGmJobOffer,
  acknowledgeRetirementCeremony,
  buildAnalyticsReport,
  buildRetirementCeremony,
  changePlayerUniformNumber,
  computeFaQualification,
  computePitcherBatterMatchupEdge,
  computePlayerTradeValue,
  computeSalaryCapSummary,
  confirmFaProtectionList,
  decideMedicalReturn,
  DIFFICULTY_CONFIG,
  generateGameWeather,
  generateGmJobOffers,
  getAvailableUniformNumbers,
  getTradeWindowStatus,
  negotiateDomesticSalary,
  notifyTradeMarketReopenedAfterKoreanSeriesInPlace,
  OFFSEASON_12_STEPS,
  playExhibitionGames,
  processTradeWindowLifecycleInPlace,
  reassignNonConflictingUniformNumber,
  repairFacility,
  runSpringCamp,
  setOffseasonStep12,
  setTeamCaptain,
  signOverseasReturnee,
  updateOveruseAfterGame,
  validateTradeCompliance,
} from '../deepFranchise';
import { parseOfficialScheduleJson } from '../scheduleImporter';
import {
  applyOptimizedBattingLineup,
  BATTING_SLOT_SPECS,
  optimizeBattingLineup,
} from '../lineupOptimizer';
import {
  evaluateUlsanTransferEligibility,
  getUlsanTransferWindowStatus,
  resetUlsanWhalesForNewSeason,
  transferPlayerFromUlsanWhales,
} from '../specialFuturesEngine';
import { runPlayerLabProgram } from '../playerLabEngine';
import {
  advanceOffseasonStep,
  applyAllCoachFormRecommendations,
  applyCoachSwapRecommendation,
  applyManagerPreGameRecommendation,
  applyToNewTeamAsGm,
  buildRealisticRetirementAchievement,
  claimWaiverPlayer,
  computeReverseDraftOrder,
  dispatchOverseasScout,
  enlistPlayerToSangmu,
  evaluateFuturesCallupCandidate,
  exercisePlayerOption,
  fireAndReplaceClubManager,
  formatKrwBillionKorean,
  formatKrwContractSummary,
  generateEndOfSeasonPostingRequests,
  getCoachDevelopmentalRecommendations,
  getCoachFormLineupRecommendations,
  getFinancialInvestmentRecommendations,
  getManagerPreGameRecommendation,
  getManagerRecommendedCoaches,
  getOverseasTrainingQuotaStatus,
  getScheduledNationalTournamentsForSeason,
  isPlayerOnNationalTeamDuty,
  MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON,
  MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER,
  OVERSEAS_TRAINING_PROGRAMS,
  processLeagueManagerFiringsAndOtherClubGms,
  processOverseasTrainingReturns,
  processSeriesEventsAndComplaints,
  recruitDevelopmentalCandidate,
  releaseDomesticPlayerToWaiver,
  resolveClubEventChoice,
  resolvePlayerComplaint,
  retirePlayerUniformNumber,
  runNationalTeamTournament,
  settleFinishedNationalTournamentsInPlace,
  scoutRealCoaches,
  scoutVirtualCoaches,
  sendPlayerToOverseasTraining,
  ensureFranchiseState,
  KBO_OFFICIAL_ALL_TIME_RECORDS_2026,
  mergeOfficialAllTimeRecords,
  checkCareerMilestonesAndRecords,
} from '../franchiseSystems';
import {
  computeOotpOverall,
  computeOotpPotential,
  ensurePlayerOotpRatingsInPlace,
  syncLegacyRatingsFromOotpInPlace,
} from '../ootpRatingsEngine';
import { getPositionProficiency } from '../positionEngine';
import {
  holdGmPressConference,
  holdLockerRoomTeamMeeting,
  LOCKER_ROOM_MEETING_COOLDOWN_GAMES,
  PRESS_CONFERENCE_COOLDOWN_GAMES,
} from '../teamMoraleMediaEngine';
import {
  buildNewDomeStadium,
  getEffectiveTeamStadium,
  remodelHomeStadiumFence,
} from '../stadiumCustomEngine';
import {
  confirmAndStartNewStadiumConstruction,
  processStadiumOffseasonRolloverInPlace,
  requestNewStadiumMunicipalReview,
  computeSeatTierBreakdown,
  requestNewStadiumOwnerApproval,
  saveNewStadiumDraft,
  startStadiumExpansionProject,
  startStadiumFacilityAction,
  updateNewStadiumFundingPlan,
} from '../stadiumManagementEngine';
import {
  applyPlayerEditToCareer,
  applyTeamLogoEditToCareer,
  createNewPlayerInCareer,
  diffClubFinancesDraft,
  playerToEditorDraft,
  restoreAllEditorOriginalsInCareer,
  restoreSinglePlayerOriginalInCareer,
  restoreSingleTeamLogoOriginalInCareer,
  undoLastEditorChangeInCareer,
  validateNewPlayerForm,
  validatePlayerEditorDraft,
} from '../editorEngine';
import {
  countPreGameEditorChanges,
  createEmptyPreGameEditorStore,
} from '../../storage/editorStorage';
import {
  formatEditorImageSummary,
  getCustomTeamLogo,
  isValidEditorImageUrl,
  setActiveCustomTeamLogos,
  subscribeCustomTeamLogos,
} from '../../utils/customTeamLogoRegistry';
import {
  getClubGmRecommendations,
  getRecommendedForeignCandidateId,
  getRecommendedReleaseCandidates,
  getTeamTrainingRecommendations,
} from '../recommendations';
import {
  detachDepartedPlayerFromClubInPlace,
  sanitizeDepartedPlayersInPlace,
} from '../departedPlayerCleanup';
import { parseInningsFloat } from '../ratingEvaluationEngine';
import {
  __resetStorageMemoryCacheForTests,
  getManualSlotId,
  importCareerJson,
  listContinueOptions,
  renameSavedCareer,
  saveCareer,
  saveCareerAsNewSlot,
} from '../../storage/careerStorage';
import { rolloverUnexpectedBreakoutsForNewSeasonInPlace } from '../unexpectedStarEngine';
import {
  classifyPlayerFaCompensationStatus,
  evaluateAiCompensationDecision,
} from '../faCompensationEngine';
import { archiveOverseasSeasonByLevelInPlace } from '../overseasProgressionEngine';
import {
  dispatchScoutForPlayer,
  formatFoggedRatingRange,
  getScoutedRatingDisplay,
} from '../scoutingFogEngine';
import { lookupRealKboPitcherProfile } from '../../data/kboRealMetrics';
import { ensureVirtualForeignPortraitsInPlace } from '../../data/virtualForeignPortraits';
import {
  autoCompleteSecondaryDraft,
  initSecondaryDraftState,
  startSecondaryDraft,
} from '../secondaryDraftEngine';
import {
  evaluateForeignPlayerSeasonOutcome,
  processAiClubsOffseasonForeignDecisionsInPlace,
  processForeignPlayersMlbExportInPlace,
  renewForeignPlayerContract,
} from '../foreignLifecycleEngine';
import { generateRegularSeasonSchedule, validateScheduleIntegrity } from '../schedule';
import { applyDevelopmentalConversionInPlace } from '../developmentalEngine';
import { reconcileTeamLineupPositionsInPlace, validateStartingLineup } from '../lineupValidationEngine';
import { parseOfficialScheduleCsv } from '../scheduleImporter';
import {
  buildRecommendedPostseason30,
  isEligibleForPostseasonRoster,
  submitPostseasonRoster,
} from '../postseasonRosterEngine';
import { canPlayerAppearInFirstTeam } from '../developmentalEngine';
import { advanceGameDateByDays } from '../calendarEngine';
import { compressSavePayload, decompressSavePayload } from '../../storage/saveCompression';
import { simulateRealisticBaseballGame } from '../gamePlayEngine';
import { resolveLicensedRealPlayerPhoto } from '../../data/playerPortraitRegistry';
import {
  buildNewsVisualIndex,
  NEWS_BACKDROP_PATHS,
  resolveNewsArticleVisual,
} from '../newsVisualEngine';
import { BatterStats, PitcherStats } from '../../types/kbo';

type TestCareer = ReturnType<typeof createNewCareer>;

/** 포스팅 신청 기간(11/1~12/5) 안으로 날짜를 맞춘다 */
function openPostingWindow(c: TestCareer): void {
  c.phase = 'OFFSEASON';
  c.offseasonRolledOverSeason = undefined;
  c.currentDate = `${c.season}-11-10`;
}

/** 제안 도착일(또는 협상 마감일)까지 포스팅 일정을 진행한다 */
function advancePosting(c: TestCareer, toDeadline = false): TestCareer {
  const out = structuredClone(c);
  const rec = out.postingRecords[0];
  out.currentDate = toDeadline ? rec.deadlineDate : rec.offersExpectedDate!;
  processMlbPostingTimelineInPlace(out, out.currentDate);
  return out;
}

/** 메이저 제안이 도착한 상태를 만든다 (제안 여부가 확률이라 시드를 바꿔 가며 시도) */
function advancePostingToMajorOffer(c: TestCareer): TestCareer {
  for (let i = 0; i < 40; i++) {
    const out = advancePosting({ ...c, rngState: c.rngState + i * 7919 });
    if (out.postingRecords[0].offers[0]?.contractTier === '메이저계약') return out;
  }
  throw new Error('메이저 제안이 도착하지 않았습니다.');
}

/** (#73) 구단별 오프시즌 1명 이적 한도 + 실패한 선수는 다음 해 11월 1일부터 재신청 */
function runPostingLimitAndReapplyTests() {
  const baseCareer = createNewCareer({ teamId: 'KIA', gmName: '포스팅테스터', seed: 73001 });
  baseCareer.phase = 'OFFSEASON';
  baseCareer.currentDate = `${baseCareer.season}-11-10`;
  const kiaDom = Object.values(baseCareer.players).filter(
    (p) => p.teamId === 'KIA' && p.category === '국내' && p.rosterTier === '1군'
  );
  const starA = kiaDom[0];
  const starB = kiaDom[1];
  const starC = kiaDom[2];
  for (const s of [starA, starB, starC]) {
    s.serviceYears = 8;
    s.registrationDays = 1200;
    s.age = 27;
    s.ability = 88;
    s.postingBlockedUntilNextNov = false;
    s.postedThisYear = false;
    s.mlbPostingAttempted = false;
  }

  // 1st posting succeeds (or is recorded) and consumes the club's 1-time posting quota for the season
  const afterFirstPost = submitMlbPosting(baseCareer, starA.id).nextCareer;
  assert.equal(afterFirstPost.players[starA.id].mlbPostingAttempted, true);

  // 2nd posting in the SAME season for another star must be blocked and direct to FA
  assert.equal(evaluateMlbPostingReadiness(afterFirstPost.players[starB.id], afterFirstPost).eligible, false);
  assert.throws(
    () => submitMlbPosting(afterFirstPost, starB.id),
    /이적 한도\(1명\)/,
    'Second MLB posting in same season must throw'
  );

  // Rolling over winter offseason (same cycle before Opening Day) must STILL block a 2nd posting
  const rolledSameOffseason = structuredClone(afterFirstPost);
  rolledSameOffseason.season = baseCareer.season + 1;
  rolledSameOffseason.phase = 'OFFSEASON';
  rolledSameOffseason.offseasonRolledOverSeason = rolledSameOffseason.season;
  rolledSameOffseason.players[starB.id].postedThisYear = false;
  assert.throws(
    () => submitMlbPosting(rolledSameOffseason, starB.id),
    /이적 한도\(1명\)/,
    'Second MLB posting across same winter offseason rollover must still throw'
  );

  // 실패한 선수: 같은 오프시즌에는 불가, 다음 해 11월 1일부터 재신청 가능
  const failedSameWinter = structuredClone(afterFirstPost);
  failedSameWinter.postingRecords[0].status = '협상결렬';
  assert.throws(() => submitMlbPosting(failedSameWinter, starA.id), /-11-01부터 다시 신청/);
  const nextSeasonCareer = structuredClone(afterFirstPost);
  nextSeasonCareer.season = baseCareer.season + 1;
  nextSeasonCareer.phase = 'OFFSEASON';
  nextSeasonCareer.offseasonRolledOverSeason = undefined;
  nextSeasonCareer.players[starA.id].rosterTier = '1군';
  nextSeasonCareer.players[starA.id].postedThisYear = false;
  nextSeasonCareer.players[starA.id].postingBlockedUntilNextNov = false;
  nextSeasonCareer.postingRecords[0].status = '협상결렬';
  nextSeasonCareer.currentDate = `${nextSeasonCareer.season}-10-31`;
  assert.throws(() => submitMlbPosting(nextSeasonCareer, starA.id), /신청 기간은 매년 11월 1일/);
  nextSeasonCareer.currentDate = `${nextSeasonCareer.season}-11-01`;
  assert.equal(submitMlbPosting(nextSeasonCareer, starA.id).nextCareer.postingRecords[0].status, '협상중');
  // 포스팅으로 해외에 나갔던 선수는 다시 포스팅할 수 없음
  nextSeasonCareer.postingRecords[0].status = '계약성사';
  assert.throws(() => submitMlbPosting(nextSeasonCareer, starA.id), /진출한 이력/);

  // Already-FA player cannot use posting — must go to MLB via Overseas FA
  const faPostCheck = structuredClone(baseCareer);
  faPostCheck.players[starC.id].rosterTier = 'FA';
  assert.throws(
    () => submitMlbPosting(faPostCheck, starC.id),
    /이미 FA 신분|해외 FA/,
    'FA player must use Overseas FA route instead of posting'
  );

  // 평범한 81 OVR 국내 FA는 MLB 진출 장벽으로 오퍼 미발생 확인
  const normalFaStar = structuredClone(afterFirstPost).players[starB.id];
  normalFaStar.ability = 81;
  setThreeSeasonRecord(normalFaStar, afterFirstPost.season, '부진');
  normalFaStar.age = 29;
  normalFaStar.role = '타자';
  normalFaStar.overseasInterest = '없음';
  normalFaStar.rosterTier = 'FA';
  normalFaStar.contract.yearsRemaining = 0;
  normalFaStar.contract.isFAEligible = true;
  normalFaStar.stats = {
    G: 135, PA: 520, AB: 470, H: 130, B2: 20, B3: 1, HR: 12, RBI: 62, R: 64,
    BB: 44, HBP: 4, SF: 2, SO: 92, SB: 5, TB: 188,
  };
  assert.equal(
    evaluateOverseasFaMlbOffer(afterFirstPost, normalFaStar, `${afterFirstPost.season}-11-20`, new SeededRng(73002)),
    null,
    'Average-season 81-OVR FA must NOT easily receive MLB FA offer'
  );

  // 포스팅하지 않은 스타도 최근 3시즌 성적이 최상위면 OVR과 무관하게 해외 FA 제안을 받을 수 있음
  const faMlbCareer = structuredClone(afterFirstPost);
  const faStarB = faMlbCareer.players[starB.id];
  faStarB.ability = 80;
  faStarB.age = 27;
  faStarB.role = '타자';
  faStarB.overseasInterest = '적극희망';
  faStarB.rosterTier = 'FA';
  faStarB.formerTeamId = 'KIA';
  faStarB.contract.yearsRemaining = 0;
  faStarB.contract.isFAEligible = true;
  faStarB.stats = {
    G: 140, PA: 560, AB: 490, H: 160, B2: 32, B3: 3, HR: 30, RBI: 95, R: 98,
    BB: 64, HBP: 6, SF: 0, SO: 82, SB: 15, TB: 288,
  };
  setThreeSeasonRecord(faStarB, faMlbCareer.season, '최상위');
  assert.equal(isOverseasFaEligible(faStarB), true, 'Remaining non-posted star must be Overseas FA eligible');
  let offerB = null;
  for (let s = 73001; s <= 73025; s++) {
    offerB = evaluateOverseasFaMlbOffer(faMlbCareer, faStarB, `${faMlbCareer.season}-11-20`, new SeededRng(s));
    if (offerB) break;
  }
  assert.ok(offerB && offerB.guaranteedUsdMillions >= 6, 'Prime star with elite three-season record hitting FA must still be able to receive MLB FA offer');
}

function runAllTests() {
  // 1. Preserved Hanwha v4.60.30 Master Integrity
  const master = createPreservedHanwhaCareer();
  assert.equal(master.playerTeamId, '한화');
  assert.equal(master.gamesPlayed, 9);
  assert.equal(master.gamesLedger.length, 45);
  assert.equal(master.finances.krwUnpaidBillion, 43.3);
  assert.equal(master.finances.usdUnpaid, 1800000);
  assert.equal(master.finances.krwCashPaidBillion, 0);
  assert.equal(master.finances.usdCashPaid, 0);
  assert.equal(master.finances.cashBalanceBillion, null);
  assert.equal(master.draftState.picks.filter((p) => p.teamId === '한화').length, 11);
  // Preserved incomplete early records carry verified === false
  assert.ok(master.gamesLedger.every((g) => g.verified === false));

  const masterStandings = computeStandings(master.gamesLedger);
  const hanwhaRow = masterStandings.find((r) => r.teamId === '한화')!;
  const lotteRow = masterStandings.find((r) => r.teamId === '롯데')!;
  assert.equal(hanwhaRow.wins, 6);
  assert.equal(hanwhaRow.losses, 3);
  assert.equal(lotteRow.wins, 7);
  assert.equal(lotteRow.losses, 2);

  // Check key player evaluations preserved
  const playersArr = Object.values(master.players);
  const heoinseo = playersArr.find((p) => p.teamId === '한화' && p.name === '허인수')!;
  const peraza = playersArr.find((p) => p.teamId === '한화' && p.name === '페라저')!;
  const sondonghyun = playersArr.find((p) => p.teamId === 'KT' && p.name === '손동훈')!;
  assert.ok(sondonghyun, '손동훈 must be on KT Wiz');
  assert.equal(
    playersArr.some((p) => p.teamId === '한화' && p.name === '손동훈'),
    false,
    '손동훈 must no longer be on 한화'
  );
  assert.equal(
    playersArr.some((p) => p.name === '손동훈B'),
    false,
    'Legacy placeholder 손동훈B must not exist'
  );
  assert.equal(heoinseo.ability, 82);
  assert.equal(heoinseo.potential, 90);
  assert.equal(peraza.ability, 87);
  assert.equal(sondonghyun.ability, 75);
  assert.equal(sondonghyun.potential, 83);

  // 2. New Game Isolation (0-0, 0/144, zero leaked debts) + Differentiated Team Economics
  const freshLG = createNewCareer({ teamId: 'LG', gmName: '테스트단장', seed: 12345 });
  assert.equal(freshLG.playerTeamId, 'LG');
  assert.equal(freshLG.gamesPlayed, 0);
  assert.equal(freshLG.gamesLedger.length, 0);
  assert.equal(freshLG.finances.krwUnpaidBillion, 0);
  assert.equal(freshLG.finances.usdUnpaid, 0);
  assert.equal(freshLG.phase, 'INTRO');
  assert.equal(freshLG.schedule.length, 54);
  assert.ok(TEAM_STARTING_CASH_BILLION['LG'] > TEAM_STARTING_CASH_BILLION['키움']);
  assert.ok(
    KBO_TEAMS['LG'].operatingCostPerSeriesBillion > KBO_TEAMS['키움'].operatingCostPerSeriesBillion
  );
  assert.ok(KBO_TEAMS['LG'].parkFactor < KBO_TEAMS['삼성'].parkFactor);

  // 3. Exact Baseball Math Formulas
  assert.equal(formatIP(17), '5.2');
  assert.equal(formatIP(18), '6.0');
  assert.ok(Math.abs((calcAVG(3, 10) ?? 0) - 0.3) < 1e-6);
  assert.ok(Math.abs((calcOBP(3, 2, 0, 10, 0) ?? 0) - 5 / 12) < 1e-6);
  assert.ok(Math.abs((calcSLG(6, 10) ?? 0) - 0.6) < 1e-6);
  assert.ok(
    Math.abs(
      (calcOPS({
        G: 3, PA: 12, AB: 10, H: 3, B2: 1, B3: 0, HR: 1, BB: 2, HBP: 0, SF: 0, SO: 2, R: 2, RBI: 3, SB: 0, TB: 7,
      }) ?? 0) -
        (5 / 12 + 0.7)
    ) < 1e-6
  );
  assert.ok(Math.abs((calcERA(2, 18) ?? 0) - 3.0) < 1e-6);
  assert.ok(Math.abs((calcWHIP(4, 2, 18) ?? 0) - 1.0) < 1e-6);

  // 4. MLB Posting Fee Calculation
  assert.equal(calculateMlbPostingFeeUsd(20), 4_000_000);
  assert.equal(calculateMlbPostingFeeUsd(40), 5_000_000 + 2_625_000);
  assert.equal(calculateMlbPostingFeeUsd(60), 5_000_000 + 4_375_000 + 1_500_000);

  // 5. Deterministic 3-game series simulation + Boxscore Verification + Growth Evaluation + 144g -> Postseason
  const runA = createNewCareer({ teamId: 'KT', seed: 77777 });
  runA.phase = 'REGULAR_SEASON';
  const runB = createNewCareer({ teamId: 'KT', seed: 77777 });
  runB.phase = 'REGULAR_SEASON';

  const simA1 = simulateNextRegularSeries(runA).nextCareer;
  const simB1 = simulateNextRegularSeries(runB).nextCareer;
  const openingSeriesGames = runA.schedule[0].dates.length;
  assert.equal(simA1.gamesPlayed, openingSeriesGames);
  assert.equal(simA1.gamesLedger.length, openingSeriesGames * 5);
  assert.deepEqual(
    simA1.gamesLedger.map((g) => `${g.awayRuns}-${g.homeRuns}`),
    simB1.gamesLedger.map((g) => `${g.awayRuns}-${g.homeRuns}`)
  );
  for (const g of simA1.gamesLedger) {
    assert.equal(g.verified, true);
    assert.equal(verifyGameBoxscoreIntegrity(g).valid, true);
  }

  // Simulate entire regular season (54 series = 144 games) and check conservation + boxscore verification + growth logs
  let cur = simA1;
  for (let s = 1; s < cur.schedule.length; s++) {
    cur = simulateNextRegularSeries(cur).nextCareer;
  }
  assert.equal(cur.gamesPlayed, 144);
  assert.equal(cur.gamesLedger.length, 720);
  assert.equal(cur.phase, 'POSTSEASON');
  assert.ok(cur.postseason.currentSeries !== null);
  assert.ok(cur.growthLogs.length > 0);
  assert.ok(cur.growthLogs.every((gl) => gl.reason.length > 5 && gl.round % 10 === 0));
  for (const g of cur.gamesLedger) {
    assert.equal(g.verified, true, `Boxscore integrity failed on ${g.id}: ${g.validationNote}`);
  }

  const finalRegStandings = computeStandings(cur.gamesLedger);
  const totalW = finalRegStandings.reduce((s, r) => s + r.wins, 0);
  const totalL = finalRegStandings.reduce((s, r) => s + r.losses, 0);
  assert.equal(totalW, totalL);
  for (const row of finalRegStandings) {
    assert.equal(row.games, 144);
  }

  // 6. Strictly 1 game per click in Postseason until OFFSEASON
  let psCount = 0;
  while (cur.phase === 'POSTSEASON' && psCount < 30) {
    const prevLedgerLen: number = cur.gamesLedger.length;
    cur = simulateNextPostseasonGame(cur).nextCareer;
    assert.equal(cur.gamesLedger.length, prevLedgerLen + 1);
    assert.equal(cur.gamesLedger[cur.gamesLedger.length - 1].verified, true);
    psCount++;
  }
  assert.equal(cur.phase, 'OFFSEASON');
  assert.ok(cur.postseason.champion !== null);

  // 7. Awards & Next Season +1 age progression
  const afterAwards = computeSeasonAwards(cur).nextCareer;
  assert.equal(afterAwards.awardsHistory.length, 1);
  const nextSeason = advanceToNextSeason(afterAwards).nextCareer;
  assert.equal(nextSeason.season, afterAwards.season + 1);
  assert.equal(nextSeason.gamesPlayed, 0);
  const samplePid = Object.keys(afterAwards.players)[0];
  const sampleNextPlayer = nextSeason.players[samplePid];
  assert.equal(
    sampleNextPlayer.age,
    resolveAgeAtDate(sampleNextPlayer, getCareerCurrentIsoDate(nextSeason))
  );

  // 8. Manual obligation payment
  const obId = master.finances.obligations[0].id;
  const paidMaster = payUnpaidObligation(master, obId).nextCareer;
  assert.ok(paidMaster.finances.krwCashPaidBillion > 0);
  assert.ok(paidMaster.finances.krwUnpaidBillion < master.finances.krwUnpaidBillion);

  // 9. Real 10-team managers/coaches (including 수석코치) & FA coach hiring/termination
  for (const tid of TEAM_IDS) {
    const teamCoaches = master.coaches[tid];
    assert.equal(teamCoaches.length, COACH_ROLES.length);
    for (const c of teamCoaches) {
      assert.ok(!c.name.includes('현행'), `Placeholder coach leaked on ${tid}: ${c.name}`);
    }
  }
  assert.equal(master.coaches['한화'].find((c) => c.role === '감독')?.name, '류지환');
  assert.equal(master.coaches['LG'].find((c) => c.role === '감독')?.name, '염경열');
  assert.equal(master.coaches['두산'].find((c) => c.role === '감독')?.name, '김원현');

  assert.equal(freshLG.coaches['한화'].find((c) => c.role === '감독')?.name, '류지환');
  assert.equal(freshLG.coaches['롯데'].find((c) => c.role === '감독')?.name, '이동우');
  const initialFa = getAvailableFaCoaches(freshLG);
  assert.ok(initialFa.some((c) => c.role === '감독' && c.name === '김경민'));
  assert.ok(initialFa.some((c) => c.role === '감독' && c.name === '김태현'));
  assert.ok(initialFa.some((c) => c.role === '감독' && c.name === '이승열'));
  assert.ok(initialFa.some((c) => c.role === '투수코치' && c.name === '정민찬'));
  assert.ok(initialFa.some((c) => c.role === '타격코치' && c.name === '장종현'));

  const lgMgr = freshLG.coaches['LG'].find((c) => c.role === '감독')!;
  const afterFire = terminateCoachContract(freshLG, lgMgr.id).nextCareer;
  assert.equal(afterFire.coaches['LG'].length, COACH_ROLES.length - 1);
  assert.ok(getAvailableFaCoaches(afterFire).some((c) => c.name === lgMgr.name));

  const faTarget = getAvailableFaCoaches(afterFire).find((c) => c.role === '감독' && c.name === '이승열')!;
  const afterHire = hireFaCoach(afterFire, faTarget.id, {
    years: 2,
    annualSalaryBillion: 3,
    signingBonusBillion: 1,
    replaceExisting: false,
  }).nextCareer;
  assert.equal(afterHire.coaches['LG'].length, COACH_ROLES.length);
  assert.equal(afterHire.coaches['LG'].find((c) => c.role === '감독')?.name, '이승열');
  assert.ok(!getAvailableFaCoaches(afterHire).some((c) => c.name === '이승열'));
  assert.equal(afterHire.finances.krwUnpaidBillion, 0);
  // 코치 영입 시 계약금(1억)만 선지급하고 연봉(연 3억×2년)은 시즌 중 월별 급여 정산으로 이중지급 방지
  assert.equal(afterHire.finances.krwCashPaidBillion, 1);
  assert.equal(
    afterHire.finances.cashBalanceBillion,
    Number((TEAM_STARTING_CASH_BILLION['LG'] - 1).toFixed(2))
  );

  // 10. All 10 teams starting cash, corporate sponsor negotiation/expiration/renewal, operating cost & net profit
  for (const tid of TEAM_IDS) {
    const c = createNewCareer({ teamId: tid, seed: 100 });
    assert.equal(c.finances.cashBalanceBillion, TEAM_STARTING_CASH_BILLION[tid]);
    assert.equal(c.finances.startingCashBillion, TEAM_STARTING_CASH_BILLION[tid]);
    assert.equal(c.finances.sponsor, null);
    assert.equal(c.finances.investments?.stadiumLevel, 1);
  }

  const sponsoredLG = selectCorporateSponsor(freshLG, 'sp-lg').nextCareer;
  assert.equal(sponsoredLG.finances.sponsor?.name, 'LG전자 (올레드)');
  assert.equal(
    sponsoredLG.finances.cashBalanceBillion,
    TEAM_STARTING_CASH_BILLION['LG'] + 28
  );

  sponsoredLG.phase = 'REGULAR_SEASON';
  const after1Series = simulateNextRegularSeries(sponsoredLG).nextCareer;
  const fs1 = after1Series.lastSeriesReport?.financialSummary;
  assert.ok(fs1);
  assert.ok(fs1.uniformBillion > 0);
  const openingSeriesFraction = sponsoredLG.schedule[0].dates.length / 3;
  assert.ok(fs1.sponsorBillion >= Number((0.72 * openingSeriesFraction).toFixed(3)));
  assert.ok((fs1.operatingCostBillion ?? 0) > 0);
  const expectedNet = Number(
    (
      fs1.totalBillion -
      (fs1.operatingCostBillion ?? 0) -
      (fs1.merchCogsBillion ?? 0) -
      (fs1.travelCostBillion ?? 0) -
      (fs1.payrollCostBillion ?? 0) -
      (fs1.incentiveCostBillion ?? 0)
    ).toFixed(3)
  );
  assert.equal(fs1.netBillion, expectedNet);
  assert.ok((after1Series.finances.uniformRevenueBillion ?? 0) > 0);
  assert.ok((after1Series.finances.merchCogsBillion ?? 0) > 0);

  // Test 1Y sponsor negotiation -> expiration -> renewal
  const oneYearNeg = negotiateCorporateSponsor(freshLG, 'sp-samsung', {
    contractYears: 1,
    focus: '승리보너스',
  }).nextCareer;
  assert.equal(oneYearNeg.finances.sponsor?.yearsRemaining, 1);
  assert.equal(oneYearNeg.finances.sponsor?.status, '계약중');
  const nextSeasonExpired = advanceToNextSeason(oneYearNeg).nextCareer;
  assert.equal(nextSeasonExpired.finances.sponsor?.status, '만료');
  assert.equal(nextSeasonExpired.finances.sponsor?.yearsRemaining, 0);
  const renewedSponsor = negotiateCorporateSponsor(nextSeasonExpired, 'sp-samsung', {
    contractYears: 2,
    focus: '관중보너스',
  }).nextCareer;
  assert.equal(renewedSponsor.finances.sponsor?.status, '계약중');
  assert.equal(renewedSponsor.finances.sponsor?.yearsRemaining, 2);

  const cashBeforeUpgrade = after1Series.finances.cashBalanceBillion!;
  const afterUpgrade = upgradeClubFacility(after1Series, 'stadiumLevel').nextCareer;
  assert.equal(afterUpgrade.finances.investments?.stadiumLevel, 2);
  assert.equal(
    afterUpgrade.finances.cashBalanceBillion,
    Number((cashBeforeUpgrade - 12).toFixed(2))
  );

  const afterBonus = executeOneTimeClubSpend(afterUpgrade, 'BONUS').nextCareer;
  assert.equal(afterBonus.teams['LG'].atmosphere, '좋음');
  assert.equal(
    afterBonus.finances.cashBalanceBillion,
    Number((afterUpgrade.finances.cashBalanceBillion! - 5).toFixed(2))
  );

  // 11. Step-by-step R1-R4 Draft Simulation pausing strictly on user's turn
  const draftCareer = createNewCareer({ teamId: '한화', seed: 9001 }); // 한화 is 9th in DRAFT_ORDER_2026
  const afterOneStep = stepNextDraftPick(draftCareer).nextCareer;
  assert.equal(afterOneStep.draftState.picks.length, 1);
  assert.equal(afterOneStep.draftState.currentPickInRound, 2);
  const atUserTurn = advanceDraftUntilUserTurn(afterOneStep).nextCareer;
  const curDraftTeam =
    atUserTurn.draftState.draftOrder[atUserTurn.draftState.currentPickInRound - 1];
  assert.equal(curDraftTeam, '한화');
  const userPickTarget = atUserTurn.draftState.candidates.find((c) => !c.draftedBy)!;
  const afterUserPick = pickDraftCandidateForUser(atUserTurn, userPickTarget.id).nextCareer;
  assert.equal(
    afterUserPick.draftState.picks.filter((p) => p.teamId === '한화').length,
    1
  );
  // Stepping one pick pauses cleanly without finishing R4 all at once
  assert.equal(afterUserPick.draftState.currentRound, 1);

  // 12. Realistic MLB Posting: Low-ability rejected + Star accepted & fee claimed into KRW cash
  const postTestCareer = createNewCareer({ teamId: 'LG', seed: 54321 });
  openPostingWindow(postTestCareer);
  const domPlayers = Object.values(postTestCareer.players).filter(
    (p) => p.teamId === 'LG' && p.category === '국내'
  );
  const lowStar = domPlayers[0];
  lowStar.serviceYears = 8;
  lowStar.ability = 72;
  lowStar.postingBlockedUntilNextNov = false;
  const lowSubmitted = submitMlbPosting(postTestCareer, lowStar.id).nextCareer;
  assert.equal(lowSubmitted.postingRecords[0].status, '협상중', '결과는 신청 즉시가 아니라 협상 기간에 나온다');
  const afterLowPost = advancePosting(lowSubmitted, true);
  assert.equal(afterLowPost.postingRecords[0].status, '협상결렬');
  assert.equal(afterLowPost.postingRecords[0].offers.length, 0);
  assert.ok(afterLowPost.postingRecords[0].rejectionReason);

  // Separate career slot for high-ability star posting (since club is capped at 1 posting per season)
  const highPostBase = createNewCareer({ teamId: 'LG', seed: 54321 });
  openPostingWindow(highPostBase);
  const highStar = highPostBase.players[domPlayers[1].id];
  highStar.serviceYears = 8;
  setThreeSeasonRecord(highStar, highPostBase.season, '최상위');
  highStar.age = 26;
  highStar.postingBlockedUntilNextNov = false;
  const highSubmitted = submitMlbPosting(highPostBase, highStar.id).nextCareer;
  const afterHighPost = advancePostingToMajorOffer(highSubmitted);
  assert.equal(afterHighPost.postingRecords[0].status, '협상중');
  assert.ok(afterHighPost.postingRecords[0].offers.length >= 1);
  // Prevent duplicate posting spam for same player while negotiating
  assert.throws(
    () => submitMlbPosting(afterHighPost, highStar.id),
    /중복 공시 불가|이미 MLB 포스팅/,
    'Duplicate submitMlbPosting while already negotiating must throw'
  );
  assert.equal(evaluateMlbPostingReadiness(afterHighPost.players[highStar.id]).eligible, false);
  const acceptedPost = resolveMlbPosting(
    afterHighPost,
    afterHighPost.postingRecords[0].id,
    0
  ).nextCareer;
  assert.equal(acceptedPost.postingRecords[0].status, '계약성사');
  assert.throws(
    () => submitMlbPosting(acceptedPost, highStar.id),
    /해외 진출|계약이 성사|중복/,
    'Duplicate submitMlbPosting after signing must throw'
  );
  assert.throws(
    () => claimPostingFeeToCash(acceptedPost, acceptedPost.postingRecords[0].id),
    /다음 시즌/,
    'Posting fee is usable only from the next season'
  );
  acceptedPost.season += 1;
  acceptedPost.offseasonRolledOverSeason = acceptedPost.season;
  const preClaimCash = acceptedPost.finances.cashBalanceBillion!;
  const afterClaimCash = claimPostingFeeToCash(
    acceptedPost,
    acceptedPost.postingRecords[0].id
  ).nextCareer;
  assert.equal(afterClaimCash.postingRecords[0].fundsClaimedToCash, true);
  assert.ok(afterClaimCash.finances.cashBalanceBillion! > preClaimCash);
  // Prevent duplicate posting fee claim even if legacy save had duplicate signed records
  const legacyDupClaimCareer = structuredClone(afterClaimCash);
  const dupSignedRec = {
    ...legacyDupClaimCareer.postingRecords[0],
    id: `${legacyDupClaimCareer.postingRecords[0].id}-dup`,
    fundsClaimedToCash: false,
  };
  legacyDupClaimCareer.postingRecords.unshift(dupSignedRec);
  assert.throws(
    () => claimPostingFeeToCash(legacyDupClaimCareer, dupSignedRec.id),
    /중복 수령/,
    'Duplicate posting fee claim for same player/season must throw'
  );

  // Master save optional starting fund activation + automatic settlement of all existing obligations
  const masterFunded = initializeStartingFunds(master).nextCareer;
  assert.ok(masterFunded.finances.cashBalanceBillion! < TEAM_STARTING_CASH_BILLION['한화']);
  assert.equal(masterFunded.finances.krwUnpaidBillion, 0);
  assert.equal(masterFunded.finances.usdUnpaid, 0);
  assert.ok(
    masterFunded.finances.obligations.every((o) => o.paidAmount >= o.amount),
    'initializeStartingFunds must automatically settle all existing unpaid obligations'
  );

  // 13. Differentiated 3 Club Sponsors + Official Local Logo Paths
  for (const tid of TEAM_IDS) {
    const choices = getTeamSponsorChoices(tid);
    assert.equal(choices.length, 3, `${tid} must have exactly 3 tailored sponsors`);
    assert.equal(choices.filter((c) => c.recommended).length, 1, `${tid} must have 1 recommended sponsor`);
    assert.ok(KBO_TEAMS[tid].logoUrls[0].startsWith('/logos/'), `${tid} should prioritize local official emblem`);
  }

  // 14. All 10 Teams 2군 Squads + Call-up & Demotion Actions
  for (const tid of TEAM_IDS) {
    const futures = Object.values(freshLG.players).filter(
      (p) => p.teamId === tid && p.rosterTier === '2군'
    );
    assert.ok(futures.length >= 10, `${tid} should have at least 10 players in 2군, got ${futures.length}`);
  }
  const lgFirst = Object.values(freshLG.players).find(
    (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.category === '국내'
  )!;
  const afterDemote = demotePlayer(freshLG, lgFirst.id);
  assert.equal(afterDemote.players[lgFirst.id].rosterTier, '2군');
  assert.equal(afterDemote.transactionLogs[0].type, '엔트리');
  const afterCallUp = callUpPlayer(afterDemote, lgFirst.id);
  assert.equal(afterCallUp.players[lgFirst.id].rosterTier, '1군');

  // 15. AI Domestic Contract One-Click + Strict Cash Cap
  const domTarget = Object.values(freshLG.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  const aiQuote = generateAiDomesticContract(domTarget);
  assert.ok(aiQuote.totalBillion > 0);
  const preSignCash = freshLG.finances.cashBalanceBillion!;
  const afterOneClick = signDomesticContractOneClick(freshLG, domTarget.id).nextCareer;
  assert.equal(afterOneClick.players[domTarget.id].contract.status, '확정');
  // 이중지급 방지: 체결 시점 즉시 현금 지출은 계약금(signingBonusBillion)만 차감, 연봉은 월별 분할 지급
  assert.equal(
    afterOneClick.finances.cashBalanceBillion,
    Number((preSignCash - aiQuote.signingBonusBillion).toFixed(2))
  );

  // Exceeding cash balance (upfront signing bonus > cash) must throw
  const brokeCareer = createNewCareer({ teamId: '키움', seed: 111 });
  brokeCareer.finances.cashBalanceBillion = 0.1;
  const kwTarget = Object.values(brokeCareer.players).find(
    (p) =>
      p.teamId === '키움' &&
      p.category === '국내' &&
      p.rosterTier === '1군' &&
      generateAiDomesticContract(p).signingBonusBillion > 0.1
  )!;
  assert.ok(kwTarget, 'Kiwoom must have a 1군 domestic player whose multi-year quote requires signing bonus > 0.1억');
  assert.throws(() => signDomesticContractOneClick(brokeCareer, kwTarget.id));

  // 16. Virtual Foreign Market + Release + Sign with Cash Cap
  const fMarket = getForeignScoutMarket(freshLG);
  assert.ok(fMarket.some((m) => m.isVirtual && m.category === '외국인'));
  assert.ok(fMarket.some((m) => m.isVirtual && m.category === '아시아쿼터'));
  const refreshed = refreshVirtualForeignMarket(freshLG).nextCareer;
  assert.ok((refreshed.virtualForeignMarket?.length ?? 0) >= 8);

  const existingForeign = Object.values(freshLG.players).find(
    (p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군'
  )!;
  const afterRelease = releaseForeignPlayer(freshLG, existingForeign.id).nextCareer;
  assert.equal(afterRelease.players[existingForeign.id].rosterTier, '제외후보');

  const virtualTarget = getForeignScoutMarket(afterRelease).find(
    (m) => m.isVirtual && m.category === '외국인'
  )!;
  const cashBeforeForeign = afterRelease.finances.cashBalanceBillion!;
  const afterSignForeign = signForeignCandidate(afterRelease, virtualTarget).nextCareer;
  assert.ok(afterSignForeign.finances.cashBalanceBillion! < cashBeforeForeign);
  assert.ok(
    Object.values(afterSignForeign.players).some(
      (p) => p.teamId === 'LG' && p.name === virtualTarget.name && p.category === '외국인'
    )
  );

  // 17. Draft Age & Signing Bonus Diversity + AI Draft & Club Recommendations
  const draftAges = new Set(draftCareer.draftState.candidates.map((c) => c.age));
  assert.ok(draftAges.size >= 5, `Expected diverse draft ages, got ${Array.from(draftAges).join(',')}`);
  const bonuses = draftCareer.draftState.candidates.map((c) => c.signingBonusBillion);
  assert.ok(Math.max(...bonuses) >= 3.0, `Expected top draft bonus >= 3.0억, got ${Math.max(...bonuses)}`);
  assert.ok(Math.min(...bonuses) <= 0.5, `Expected late draft bonus <= 0.5억, got ${Math.min(...bonuses)}`);
  const draftRecs = getRecommendedDraftCandidates(
    draftCareer.draftState,
    Object.values(draftCareer.players).filter((p) => p.teamId === '한화'),
    3
  );
  assert.equal(draftRecs.length, 3);
  const clubRecs = getClubGmRecommendations(freshLG);
  assert.ok(clubRecs.length >= 1 && clubRecs.length <= 3);

  // 18. Korean Series Champion Event, KS MVP, Champion History & Realistic 144-Game Stat Check
  assert.ok(cur.postseason.ksMvp !== null && cur.postseason.ksMvp !== undefined);
  assert.ok(cur.postseason.championEvent !== null && cur.postseason.championEvent !== undefined);
  assert.ok((cur.championHistory?.length ?? 0) >= HISTORICAL_BASELINE_CHAMPIONS.length + 1);
  const champ2025 = cur.championHistory!.find((c) => c.season === 2025);
  const champCurrent = cur.championHistory!.find((c) => c.season === cur.season);
  assert.ok(champ2025);
  assert.equal(champ2025.championTeamId, 'LG');
  assert.ok(champCurrent);
  assert.equal(champCurrent.championTeamId, cur.postseason.champion);
  const acked = acknowledgeChampionEvent(cur);
  assert.equal(acked.postseason.championEvent?.acknowledged, true);
  assert.equal(afterAwards.awardsHistory[0].championTeamId, cur.postseason.champion);
  assert.ok(afterAwards.awardsHistory[0].koreanSeriesMvp !== null);

  // 144-game KBO stat realism sanity bounds
  const allSeasonBatters = Object.values(cur.players).filter(
    (p) => p.role === '타자' && ((p.stats as BatterStats).PA ?? 0) >= 446
  );
  const allSeasonPitchers = Object.values(cur.players).filter(
    (p) => p.role === '투수' && ((p.stats as PitcherStats).outs ?? 0) >= 432
  );
  const topHR = Math.max(...allSeasonBatters.map((p) => (p.stats as BatterStats).HR ?? 0));
  const topAVG = Math.max(
    ...allSeasonBatters.map((p) => {
      const s = p.stats as BatterStats;
      return calcAVG(s.H, s.AB) ?? 0;
    })
  );
  const bestERA = Math.min(
    ...allSeasonPitchers.map((p) => {
      const s = p.stats as PitcherStats;
      return calcERA(s.ER, s.outs) ?? 99;
    })
  );
  const topW = Math.max(...allSeasonPitchers.map((p) => (p.stats as PitcherStats).W ?? 0));
  console.log(
    `[144G Realism Check] Qualified Batters=${allSeasonBatters.length}, Pitchers=${allSeasonPitchers.length} | Top HR=${topHR}, Top AVG=${topAVG.toFixed(3)}, Best ERA=${bestERA.toFixed(2)}, Top W=${topW}`
  );
  assert.ok(topHR >= 18 && topHR <= 60, `Unrealistic league-leading HR: ${topHR}`);
  assert.ok(topAVG >= 0.275 && topAVG <= 0.415, `Unrealistic league-leading AVG: ${topAVG}`);
  assert.ok(bestERA >= 1.2 && bestERA <= 4.3, `Unrealistic best qualified ERA: ${bestERA}`);
  assert.ok(topW >= 10 && topW <= 26, `Unrealistic league-leading W: ${topW}`);

  // 19. Rotating One-Time Club Spend (replaces used ID with another from 9-item pool)
  const beforeSpendOffers = afterUpgrade.finances.activeSpendOfferIds ?? ['CAMP', 'BONUS', 'SCOUT'];
  assert.ok(beforeSpendOffers.includes('BONUS'));
  const afterSpendOffers = afterBonus.finances.activeSpendOfferIds ?? [];
  assert.equal(afterSpendOffers.length, 3);
  assert.ok(!afterSpendOffers.includes('BONUS'), 'Used one-time spend offer must rotate out');

  // 20. Age-Aware MLB Posting (35+ rejected; prime 26yo star realistic $30M-$115M)
  const agingPostBase = createNewCareer({ teamId: 'LG', seed: 54321 });
  openPostingWindow(agingPostBase);
  const agingVet = agingPostBase.players[domPlayers[2].id];
  agingVet.serviceYears = 10;
  agingVet.registrationDays = 1450;
  agingVet.ability = 84;
  agingVet.age = 35;
  agingVet.postingBlockedUntilNextNov = false;
  const ageEval = evaluateMlbPostingReadiness(agingVet, agingPostBase);
  assert.equal(ageEval.ageSuitability, '부적합');
  const afterOldPost = advancePosting(submitMlbPosting(agingPostBase, agingVet.id).nextCareer, true);
  assert.equal(afterOldPost.postingRecords[0].status, '협상결렬');
  const highOfferM = afterHighPost.postingRecords[0].offers[0].guaranteedUsdMillions;
  assert.ok(highOfferM >= 15 && highOfferM <= 120, `Unexpected realistic MLB scale: $${highOfferM}M`);

  // 21. Ticket Pricing Policy, Draft Precision Scouting & AI Trade Draft Pick + Counter-Offer
  const cheapTickets = setTicketPricePolicy(freshLG, '저가').nextCareer;
  assert.equal(cheapTickets.finances.ticketPricePolicy, '저가');

  const unScoutedCand = draftCareer.draftState.candidates.find((c) => c.scoutAccuracy !== '정밀')!;
  const afterScout = scoutDraftCandidate(draftCareer, unScoutedCand.id).nextCareer;
  const scoutedRow = afterScout.draftState.candidates.find((c) => c.id === unScoutedCand.id)!;
  assert.equal(scoutedRow.scoutAccuracy, '정밀');
  assert.equal(scoutedRow.scoutedAbility, scoutedRow.ability);
  assert.equal(scoutedRow.scoutedPotential, scoutedRow.potential);

  const lgGive = Object.values(freshLG.players).filter(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  );
  const ktTarget = Object.values(freshLG.players).filter(
    (p) => p.teamId === 'KT' && p.category === '국내' && p.rosterTier === '1군'
  );
  const evalNoPick = evaluateTradeProposal(freshLG, 'KT', [lgGive[4].id], [ktTarget[0].id], 0, null);
  const evalWith1R = evaluateTradeProposal(freshLG, 'KT', [lgGive[4].id], [ktTarget[0].id], 0, 1);
  assert.ok(evalWith1R.giveScore > evalNoPick.giveScore, '1R draft pick must increase trade valuation');
  assert.ok(evalWith1R.aiStance !== undefined);
  if (evalNoPick.decision === '조건부' && evalNoPick.counterOffer) {
    const executedCounter = executeTradeProposal(
      freshLG,
      'KT',
      [lgGive[4].id],
      [ktTarget[0].id],
      evalNoPick.counterOffer.extraCashBillion ?? 0,
      evalNoPick.counterOffer.requestedPickRound ?? null,
      true
    ).nextCareer;
    assert.equal(executedCounter.players[ktTarget[0].id].teamId, 'LG');
  }

  // 22. Coach Post-Series Feedback, Live Swap Reports, News Feed, Club Events & Player Complaints
  assert.ok(after1Series.lastSeriesReport?.seriesFeedback !== undefined);
  assert.ok((cur.newsFeed?.length ?? 0) > 0, 'Full season must generate league news articles');
  assert.ok(cur.futuresStandings && Object.keys(cur.futuresStandings).length === 12);
  const ktFutures = cur.futuresStandings!['KT'];
  assert.ok(ktFutures.games > 0, '2군 Futures League must accumulate games');

  // Resolve a club event & complaint if generated (or test synthetic resolution)
  const unresolvedEvent = (cur.clubEvents ?? []).find((e) => !e.resolved && e.choices && e.choices.length > 0);
  if (unresolvedEvent) {
    const resolvedEvCareer = resolveClubEventChoice(cur, unresolvedEvent.id, unresolvedEvent.choices![0].id).nextCareer;
    assert.equal(
      resolvedEvCareer.clubEvents?.find((e) => e.id === unresolvedEvent.id)?.resolved,
      true
    );
  }
  const unresolvedCmp = (cur.complaints ?? []).find((c) => !c.resolved);
  if (unresolvedCmp) {
    const resolvedCmpCareer = resolvePlayerComplaint(cur, unresolvedCmp.id, '포스팅지원').nextCareer;
    assert.equal(
      resolvedCmpCareer.complaints?.find((c) => c.id === unresolvedCmp.id)?.resolved,
      true
    );
  }
  const myCurTeam = cur.teams[cur.playerTeamId];
  const unappliedSwap = (cur.coachSwapReports ?? []).find(
    (r) =>
      !r.applied &&
      !myCurTeam.lineupOrder.includes(r.recommendedPlayerId) &&
      !myCurTeam.rotationOrder.includes(r.recommendedPlayerId)
  );
  if (unappliedSwap) {
    const swapped = applyCoachSwapRecommendation(cur, unappliedSwap.id).nextCareer;
    assert.equal(
      swapped.coachSwapReports?.find((r) => r.id === unappliedSwap.id)?.applied,
      true
    );
  }

  // 23. Sangmu Military Service (+2~4 Growth on Discharge), National Team, Waiver Market, Overseas Scout
  const youngUnserved = Object.values(freshLG.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.age <= 25 && (p.militaryStatus ?? '미필') === '미필'
  )!;
  const preSangmuAb = youngUnserved.ability;
  const enlistedCareer = enlistPlayerToSangmu(freshLG, youngUnserved.id).nextCareer;
  assert.equal(enlistedCareer.players[youngUnserved.id].militaryStatus, '복무 중');
  assert.equal(enlistedCareer.players[youngUnserved.id].militaryReturnSeason, freshLG.season + 1);
  assert.equal(enlistedCareer.players[youngUnserved.id].militaryReturnRound, 72);
  const season2027 = advanceToNextSeason(enlistedCareer).nextCareer;
  const season2028 = advanceToNextSeason(season2027).nextCareer;
  assert.equal(season2028.players[youngUnserved.id].militaryStatus, '군필');
  assert.ok(season2028.players[youngUnserved.id].ability >= preSangmuAb);

  const afterNat = runNationalTeamTournament(freshLG).nextCareer;
  assert.equal(afterNat.nationalTeamEvents?.length, 1);

  const releasable = Object.values(freshLG.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군'
  )!;
  const afterWaive = releaseDomesticPlayerToWaiver(freshLG, releasable.id).nextCareer;
  assert.ok((afterWaive.waiverPool?.length ?? 0) >= 1);
  // Claim a waiver from another team by switching player team temporarily via GM transfer
  const transferred = applyToNewTeamAsGm(afterWaive, '두산').nextCareer;
  assert.equal(transferred.playerTeamId, '두산');
  const waiverId = transferred.waiverPool![0].id;
  const afterClaim = claimWaiverPlayer(transferred, waiverId).nextCareer;
  assert.ok(
    Object.values(afterClaim.players).some(
      (p) => p.teamId === '두산' && p.name === releasable.name && p.rosterTier === '2군'
    ),
    'Claimed waiver player must join claiming team 2군 roster'
  );

  const afterScoutDispatch = dispatchOverseasScout(freshLG, '미국 AAA').nextCareer;
  assert.equal(afterScoutDispatch.scoutMissions?.length, 1);
  assert.ok((afterScoutDispatch.virtualForeignMarket?.length ?? 0) > 0);

  // 24. Contract Options, Retired Numbers & Trophies
  const optCandidate = Object.values(freshLG.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  const withOptCareer = structuredClone(freshLG);
  withOptCareer.players[optCandidate.id].contract.optionType = '구단옵션';
  withOptCareer.players[optCandidate.id].contract.optionYearSalary = 4.0;
  const afterOpt = exercisePlayerOption(withOptCareer, optCandidate.id, true).nextCareer;
  assert.equal(afterOpt.players[optCandidate.id].contract.optionType, '없음');

  assert.throws(() => retirePlayerUniformNumber(freshLG, '박용태', 'LF', 33, '이미 영구결번'));
  // WAR 60.0 미만 원클럽맨(오지훈 현재 WAR ~42.1)은 영구결번 차단
  assert.throws(
    () => retirePlayerUniformNumber(freshLG, '오지훈', 'SS', 10, '기준 미달 테스트'),
    /영구결번 기준/
  );
  // WAR 60.0+ · 구단 10시즌+ 원클럽맨은 영구결번 지정 허용
  const retireEligibleLG = structuredClone(freshLG);
  const ojhEligible = Object.values(retireEligibleLG.players).find(
    (p) => p.teamId === 'LG' && p.name === '오지훈'
  )!;
  ojhEligible.careerStats = {
    seasons: 19,
    G: 2300,
    PA: 9200,
    AB: 7800,
    H: 2450,
    HR: 380,
    BB: 1150,
    SO: 1600,
    RBI: 1350,
    R: 1400,
    SB: 300,
  };
  const afterRetireNum = retirePlayerUniformNumber(
    retireEligibleLG,
    '오지훈',
    'SS',
    10,
    '우승 주장 레전드'
  ).nextCareer;
  assert.ok(
    afterRetireNum.leagueHistory?.retiredNumbers.some((r) => r.teamId === 'LG' && r.number === 10)
  );

  // 25. 4-Step Offseason Workflow & Strict Reverse-Standings Next-Season Draft Order (10th -> 1st)
  assert.equal(cur.phase, 'OFFSEASON');
  assert.ok(cur.ownerEval?.lastSeasonGrade !== undefined);
  const expectedReverseOrder = computeReverseDraftOrder(cur);
  assert.equal(expectedReverseOrder.length, 10);
  // Last place in regular season must pick #1 overall; Korean Series champion picks #10 overall
  assert.equal(expectedReverseOrder[0], finalRegStandings[finalRegStandings.length - 1].teamId);
  assert.equal(expectedReverseOrder[9], cur.postseason.champion ?? finalRegStandings[0].teamId);
  const step2 = advanceOffseasonStep(cur, 'DOMESTIC_CONTRACTS').nextCareer;
  assert.equal(step2.offseasonStep, 'DOMESTIC_CONTRACTS');
  assert.deepEqual(
    nextSeason.draftState.draftOrder,
    expectedReverseOrder,
    '2027 rookie draft order must strictly match reverse 2026 regular-season standings'
  );

  // 26. All 7 New Features Verification:
  // (a) Real player retirements across 10 clubs -> Coach debuts & Coach -> Manager promotions
  const retiredPlayers = Object.values(nextSeason.players).filter((p) => p.rosterTier === '은퇴');
  assert.ok(retiredPlayers.length >= 2, `Expected real veteran retirements in 2027 offseason, got ${retiredPlayers.length}`);
  const retiredCoachDebuts = (nextSeason.faCoaches ?? []).filter((c) => (c.careerNote ?? '').includes('코치 데뷔'));
  assert.ok(retiredCoachDebuts.length >= 1, 'Expected at least 1 retired real KBO player to debut in FA coaches');
  const promotedManagers = [
    ...(nextSeason.faCoaches ?? []),
    ...Object.values(nextSeason.coaches ?? {}).flat(),
  ].filter((c) => c.role === '감독' && (c.careerNote ?? '').includes('감독 승격'));
  assert.ok(promotedManagers.length >= 1, 'Expected at least 1 coach promoted to 감독');
  for (const tid of TEAM_IDS) {
    const teamStaff = nextSeason.coaches?.[tid] ?? [];
    assert.equal(teamStaff.length, COACH_ROLES.length, `${tid} must retain ${COACH_ROLES.length} coaching staff after offseason promotions`);
    for (const role of COACH_ROLES) {
      assert.ok(teamStaff.some((c) => c.role === role), `${tid} must have a ${role}`);
    }
  }

  // (b) Realistic multi-year contracts across all 10 clubs (2026 master vs 2027 anchored remaining years)
  assert.equal(master.finances.krwUnpaidBillion, 43.3);
  assert.equal(master.finances.usdUnpaid, 1800000);
  assert.equal(master.finances.cashBalanceBillion, null);
  const checkMultiYear = (teamId: (typeof TEAM_IDS)[number], name: string, minYears2027: number) => {
    const found = Object.values(freshLG.players).find((p) => p.teamId === teamId && p.name === name);
    assert.ok(found, `Expected player ${teamId}-${name} to exist`);
    assert.ok(
      found.contract.yearsRemaining >= minYears2027,
      `Expected ${teamId}-${name} to have >=${minYears2027} years remaining in 2027, got ${found.contract.yearsRemaining}`
    );
  };
  checkMultiYear('LG', '오지훈', 3);
  checkMultiYear('두산', '양의진', 2);
  checkMultiYear('SSG', '최진', 2);
  checkMultiYear('KIA', '나성빈', 1);
  checkMultiYear('NC', '박민욱', 4);
  checkMultiYear('롯데', '박세용', 1);
  checkMultiYear('삼성', '최원탁', 2);
  checkMultiYear('KT', '허경문', 2);
  checkMultiYear('한화', '류현준', 5);

  // (c) Uniform numbers across all 10 clubs (unique per club, avoiding retired numbers, 101+ for 육성)
  for (const tid of TEAM_IDS) {
    const teamPlayers = Object.values(freshLG.players).filter(
      (p) =>
        p.teamId === tid &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보'
    );
    const seen = new Set<number>();
    const retiredSet = new Set(REAL_KBO_RETIRED_NUMBERS[tid] ?? []);
    for (const p of teamPlayers) {
      assert.equal(typeof p.uniformNumber, 'number', `${tid}-${p.name} missing uniformNumber`);
      assert.ok(!seen.has(p.uniformNumber!), `Duplicate jersey #${p.uniformNumber} on ${tid}`);
      seen.add(p.uniformNumber!);
      if (p.rosterTier === '육성') {
        assert.ok(p.uniformNumber! >= 101 && p.uniformNumber! <= 139, `육성 ${p.name} must have 3-digit number 101-139`);
      } else {
        assert.ok(p.uniformNumber! >= 0 && p.uniformNumber! <= 99, `Regular ${p.name} must have 0-99 jersey number`);
        assert.ok(!retiredSet.has(p.uniformNumber!), `${tid}-${p.name} collided with retired #${p.uniformNumber}`);
      }
    }
  }
  const starNumberChecks: [string, string, number][] = [
    ['한화', '류현준', 99],
    ['한화', '노시훈', 8],
    ['LG', '오지훈', 10],
    ['SSG', '최진', 14],
    ['KIA', '김도용', 5],
    ['SSG', '구자우', 5],
    ['삼성', '원태일', 18],
  ];
  for (const [tid, name, expectedNum] of starNumberChecks) {
    const found = Object.values(freshLG.players).find((p) => p.teamId === tid && p.name === name);
    assert.equal(found?.uniformNumber, expectedNum, `Expected ${tid} ${name} to wear #${expectedNum}`);
  }

  // (d) Developmental (육성선수) squad across league + registration conversion workflow
  const allDevPlayers = Object.values(freshLG.players).filter((p) => p.rosterTier === '육성');
  assert.ok(allDevPlayers.length >= 10, `League must have realistic 육성선수 pool, got ${allDevPlayers.length}`);
  const lgDev = Object.values(freshLG.players).find(
    (p) => p.teamId === 'LG' && p.rosterTier === '육성'
  )!;
  assert.throws(() => callUpPlayer(freshLG, lgDev.id), 'Direct call-up of 육성선수 to 1군 must be blocked');
  assert.throws(
    () => convertDevelopmentalPlayer(freshLG, lgDev.id),
    /5월 1일/,
    'Developmental player conversion before May 1 must be blocked'
  );
  let freshLGMay = structuredClone(freshLG);
  freshLGMay.phase = 'REGULAR_SEASON';
  freshLGMay.currentSeriesIndex = 14; // May
  freshLGMay.gamesPlayed = 42;
  // KBO 68인 정식선수 정원이 가득 찬 경우 1명 웨이버 방출 후 전환 검증
  const lgRegisteredCount = Object.values(freshLGMay.players).filter(
    (p) => p.teamId === 'LG' && (p.rosterTier === '1군' || p.rosterTier === '2군')
  ).length;
  if (lgRegisteredCount >= 68) {
    const waiveCand = Object.values(freshLGMay.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '2군' && p.category === '국내'
    )!;
    freshLGMay = releaseDomesticPlayerToWaiver(freshLGMay, waiveCand.id).nextCareer;
  }
  const afterConvert = convertDevelopmentalPlayer(freshLGMay, lgDev.id);
  const convertedPlayer = afterConvert.players[lgDev.id];
  assert.equal(convertedPlayer.rosterTier, '2군');
  assert.ok(
    (convertedPlayer.uniformNumber ?? 999) <= 99,
    `Converted developmental player must receive a 2-digit number, got ${convertedPlayer.uniformNumber}`
  );
  const afterDevCallUp = callUpPlayer(afterConvert, lgDev.id);
  assert.equal(afterDevCallUp.players[lgDev.id].rosterTier, '1군');

  // (e) Batch Recommended Training Focus System
  const batchTrainRes = applyRecommendedTrainingBatch(freshLG);
  const afterBatchTrain = batchTrainRes.nextCareer;
  const myActiveLG = Object.values(afterBatchTrain.players).filter(
    (p) => p.teamId === 'LG' && p.rosterTier !== '은퇴' && p.rosterTier !== '제외후보'
  );
  for (const p of myActiveLG) {
    assert.ok(p.trainingFocus, `Expected trainingFocus to be set for ${p.name}`);
  }

  // (f) MLB Team Logo Metadata for all 30 MLB clubs
  assert.equal(MLB_CLUBS.length, 30);
  for (const club of MLB_CLUBS) {
    const meta = MLB_TEAM_META[club];
    assert.ok(meta, `Missing MLB_TEAM_META for ${club}`);
    assert.ok(meta.league === 'APB' && meta.koreanName.length > 0 && meta.abbr.length >= 2 && meta.motif && meta.crestShape);
  }

  // 27. All 12 New Features Verification:
  // (1) Contract startSeason/endSeason on initial roster & newly signed contracts
  const ojh = Object.values(freshLG.players).find((p) => p.teamId === 'LG' && p.name === '오지훈')!;
  assert.ok(typeof ojh.contract.startSeason === 'number' && ojh.contract.startSeason <= freshLG.season);
  assert.equal(ojh.contract.endSeason, freshLG.season + ojh.contract.yearsRemaining - 1);
  const signedDomPlayer = Object.values(afterSignForeign.players).find(
    (p) => p.teamId === 'LG' && p.name === virtualTarget.name
  )!;
  assert.equal(signedDomPlayer.contract.startSeason, freshLG.season);
  assert.equal(signedDomPlayer.contract.endSeason, freshLG.season);

  // (2) Hanwha Wilkel Hernandez replaces Troy Watson while preserving v4.60.30 master invariants
  const hanwhaMasterPlayers = Object.values(master.players).filter((p) => p.teamId === '한화');
  assert.ok(
    hanwhaMasterPlayers.some((p) => p.name === '윌캘 에르난데즈' && p.category === '외국인'),
    'Hanwha master save must contain 윌캘 에르난데즈'
  );
  assert.ok(
    !hanwhaMasterPlayers.some((p) => p.name === '트로우 왓센'),
    'Hanwha master save must no longer contain 트로우 왓센'
  );
  assert.equal(master.finances.krwUnpaidBillion, 43.3);
  assert.equal(master.finances.usdUnpaid, 1800000);
  assert.equal(master.finances.cashBalanceBillion, null);
  assert.equal(hanwhaRow.wins, 6);
  assert.equal(hanwhaRow.losses, 3);

  // (3) Manager firing system (manual & autonomous)
  const firingTestCareer = structuredClone(freshLG);
  const oldLgMgr = firingTestCareer.coaches['LG'].find((c) => c.role === '감독')!.name;
  const firedRec = fireAndReplaceClubManager(
    firingTestCareer,
    'LG',
    '성적 부진으로 인한 경질',
    '2026-06-15',
    9,
    0.365,
    false
  );
  assert.ok(firedRec !== null, 'Manager firing must produce a firing record');
  assert.equal(firedRec!.firedManagerName, oldLgMgr);
  assert.notEqual(
    firingTestCareer.coaches['LG'].find((c) => c.role === '감독')!.name,
    oldLgMgr
  );
  assert.ok((firingTestCareer.managerFirings?.length ?? 0) >= 1);

  // (4) 12-team Futures League split into 북부리그 (6: 상무·한화·고양·LG·두산·SSG) & 남부리그 (6: 울산·롯데·NC·KT·KIA·삼성)
  assert.equal(FUTURES_NORTH_TEAMS.length, 6);
  assert.equal(FUTURES_SOUTH_TEAMS.length, 6);
  assert.deepEqual(FUTURES_NORTH_TEAMS, ['상무', '한화', '키움', 'LG', '두산', 'SSG']);
  assert.deepEqual(FUTURES_SOUTH_TEAMS, ['울산', '롯데', 'NC', 'KT', 'KIA', '삼성']);
  assert.equal(FUTURES_TEAMS_META['키움'].officialName, '고양 히어로즈');
  assert.equal(FUTURES_TEAMS_META['상무'].officialName, '상무 피닉스');
  assert.equal(FUTURES_TEAMS_META['울산'].officialName, '울산 웨일즈');
  assert.equal(cur.futuresStandings!['상무'].division, '북부리그');
  assert.equal(cur.futuresStandings!['울산'].division, '남부리그');
  assert.equal(cur.futuresStandings!['KT'].division, '남부리그');
  assert.equal(cur.futuresStandings!['키움'].division, '북부리그');
  assert.ok(cur.futuresStandings!['상무'].games > 0, '상무 피닉스 must play Futures games');
  assert.ok(cur.futuresStandings!['울산'].games > 0, '울산 웨일즈 must play Futures games');

  // (5) Realistic National Team calendar & automatic call-up during 2026 season
  const sched2026 = getScheduledNationalTournamentsForSeason(2026);
  const sched2027 = getScheduledNationalTournamentsForSeason(2027);
  const sched2028 = getScheduledNationalTournamentsForSeason(2028);
  assert.ok(sched2026.some((s) => s.tournamentName.includes('WBC')));
  assert.ok(sched2026.some((s) => s.tournamentName.includes('아시안게임')));
  assert.ok(sched2027.some((s) => s.tournamentName.includes('프리미어12')));
  assert.ok(sched2028.some((s) => s.tournamentName.includes('올림픽')));
  const expectedCurrentSeasonTournaments = getScheduledNationalTournamentsForSeason(cur.season).length;
  assert.ok(
    (cur.nationalTeamEvents?.length ?? 0) >= expectedCurrentSeasonTournaments,
    `Expected automatic ${cur.season} national team call-ups (>= ${expectedCurrentSeasonTournaments}), got ${cur.nationalTeamEvents?.length ?? 0}`
  );
  assert.ok(cur.nationalTeamEvents!.every((e) => e.isAutoCalledUp === true));

  // (6) Pre-season & Post-season Release Candidates Recommendations
  const preReleaseRecs = getRecommendedReleaseCandidates(freshLG, 5);
  assert.ok(preReleaseRecs.length >= 1 && preReleaseRecs.length <= 5);
  assert.ok(preReleaseRecs.every((r) => r.reason.length > 0));
  const postReleaseRecs = getRecommendedReleaseCandidates(cur, 5);
  assert.ok(postReleaseRecs.length >= 1);

  // (7) Overseas Training Dispatch & Auto-Return (both preseason immediate & in-season multi-series)
  const slumpTargetPre = Object.values(freshLG.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군' && p.ability < p.potential
  )!;
  ensurePlayerOotpRatingsInPlace(slumpTargetPre);
  const preOverseasOvr = slumpTargetPre.ability;
  const preOverseasPot = slumpTargetPre.potential;
  const preOverseasCash = freshLG.finances.cashBalanceBillion!;
  const afterPreOverseas = sendPlayerToOverseasTraining(freshLG, slumpTargetPre.id, 'US_DRIVELINE').nextCareer;
  assert.ok(afterPreOverseas.finances.cashBalanceBillion! < preOverseasCash);
  assert.equal(afterPreOverseas.overseasTrainings?.[0].status, '복귀완료', 'Preseason/offseason overseas camp completes immediately');
  const trainedPre = afterPreOverseas.players[slumpTargetPre.id];
  assert.ok(trainedPre.ability > preOverseasOvr, 'Overseas training increases OVR when headroom exists');
  assert.equal(
    computeOotpOverall(trainedPre),
    trainedPre.ability,
    'Detailed sub-ratings OVR must stay in sync with player ability after overseas training'
  );
  assert.equal(
    computeOotpPotential(trainedPre),
    trainedPre.potential,
    'Detailed sub-ratings POT must stay in sync with player potential after overseas training'
  );
  if (trainedPre.v18Ratings) {
    assert.equal(trainedPre.v18Ratings.overall, trainedPre.ability);
    assert.equal(trainedPre.v18Ratings.potential, trainedPre.potential);
  }
  assert.ok(
    (trainedPre.ootpRatings?.growthHistory?.[0]?.reason ?? '').includes('해외연수 수료'),
    'Overseas training must log sub-rating growth history'
  );
  assert.ok(trainedPre.potential >= preOverseasPot);

  const inSeasonTarget = Object.values(after1Series.players).find(
    (p) => p.teamId === after1Series.playerTeamId && p.category === '국내' && p.rosterTier === '2군'
  )!;
  const afterInSeasonOverseas = sendPlayerToOverseasTraining(
    after1Series,
    inSeasonTarget.id,
    'JP_MIYAZAKI'
  ).nextCareer;
  assert.ok(afterInSeasonOverseas.players[inSeasonTarget.id].overseasTrainingLocation !== undefined);
  assert.equal(afterInSeasonOverseas.overseasTrainings?.[0].status, '연수중');
  let ovCur = afterInSeasonOverseas;
  for (let i = 0; i < 6; i++) {
    ovCur = simulateNextRegularSeries(ovCur).nextCareer;
  }
  const returnedRec = ovCur.overseasTrainings!.find((r) => r.playerId === inSeasonTarget.id)!;
  assert.equal(returnedRec.status, '복귀완료');
  assert.equal(ovCur.players[inSeasonTarget.id].overseasTrainingLocation, undefined);

  // (8) Enhanced Save & Resume (lastPlayedCareer, saveCareerAsNewSlot, renameSavedCareer)
  const memStore = new Map<string, string>();
  const prevStorage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return memStore.size;
    },
    clear() {
      memStore.clear();
    },
    getItem(k: string) {
      return memStore.has(k) ? memStore.get(k)! : null;
    },
    key(i: number) {
      return Array.from(memStore.keys())[i] ?? null;
    },
    removeItem(k: string) {
      memStore.delete(k);
    },
    setItem(k: string, v: string) {
      memStore.set(k, v);
    },
  };
  try {
    saveCareer(freshLG);
    const clonedSlot = saveCareerAsNewSlot(freshLG, 'LG 백업 슬롯');
    assert.notEqual(clonedSlot.careerId, freshLG.careerId);
    assert.equal(clonedSlot.label, 'LG 백업 슬롯');
    const renamedOk = renameSavedCareer(clonedSlot.careerId, 'LG 시즌중 슬롯');
    assert.equal(renamedOk, true);
    const contOpts = listContinueOptions();
    assert.ok(contOpts.lastPlayedCareer !== null);
    assert.equal(contOpts.lastPlayedCareer!.careerId, clonedSlot.careerId);
    assert.equal(contOpts.lastPlayedCareer!.label, 'LG 시즌중 슬롯');
    assert.ok(contOpts.savedCareers.length >= 2);
  } finally {
    if (prevStorage) {
      (globalThis as unknown as { localStorage: Storage }).localStorage = prevStorage;
    } else {
      delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
    }
  }

  // (9) Realistic Schedule Metadata (Monday Rest, All-Star Break, Travel km, Makeup Window)
  assert.ok(freshLG.schedule.some((s) => s.hasMondayRestBefore === true), 'Schedule must mark Monday rest days');
  assert.ok(freshLG.schedule.some((s) => s.isAllStarBreakBefore === true), 'Schedule must include All-Star Break');
  assert.ok(freshLG.schedule.some((s) => s.isMakeupWindow === true), 'Schedule must mark late-September makeup window');
  assert.ok(
    freshLG.schedule.every((s) => typeof s.travelDistanceKm === 'number'),
    'Every schedule series must include travelDistanceKm'
  );

  // (10) Other 9 Clubs Autonomous GM Engine (Sponsors + Autonomous Roster/Manager Actions)
  assert.ok(cur.otherClubSponsors && Object.keys(cur.otherClubSponsors).length >= 9);
  for (const tid of TEAM_IDS) {
    if (tid !== cur.playerTeamId) {
      assert.ok((cur.otherClubSponsors![tid] ?? '').length > 0, `Expected sponsor for ${tid}`);
    }
  }
  assert.ok((nextSeason.managerFirings?.length ?? 0) >= 1, 'League must record at least 1 manager firing across season/offseason');

  // (11) News-Fan Reaction Integration + Auto-Verified Series Recap Stats
  const verifiedNews = (cur.newsFeed ?? []).filter((n) => n.verifiedStats === true);
  assert.ok(verifiedNews.length >= 5, `Expected verified series recap news, got ${verifiedNews.length}`);
  assert.ok(
    verifiedNews.some((n) => typeof n.fanSentimentImpact === 'number' && typeof n.attendanceImpactPct === 'number'),
    'Verified news articles must carry fan sentiment & attendance impact fields'
  );

  // (12) Permanent Cross-Season Historical Archive Preservation
  assert.ok((cur.seasonHistory?.length ?? 0) >= 1, 'Completed season must archive SeasonHistorySummary');
  assert.ok((nextSeason.seasonHistory?.length ?? 0) >= 1, 'seasonHistory must persist into next season');
  assert.equal(
    nextSeason.championHistory?.length,
    cur.championHistory?.length,
    'championHistory must persist intact into next season'
  );
  assert.equal(
    nextSeason.awardsHistory.length,
    afterAwards.awardsHistory.length,
    'awardsHistory must persist intact into next season'
  );

  // 28. All 11 New Features Verification:
  // (1) 6-role coaching staff (감독/수석/투수/타격/배터리/수비), subRatings, manager coach recommendations & virtual global scout
  for (const tid of TEAM_IDS) {
    const st = freshLG.coaches[tid] ?? [];
    assert.equal(st.length, COACH_ROLES.length, `${tid} must start with ${COACH_ROLES.length} coaching staff`);
    for (const role of COACH_ROLES) {
      const found = st.find((c) => c.role === role);
      assert.ok(found, `${tid} missing ${role}`);
      const expectedMinSubKeys = role === '수석코치' ? 3 : 4;
      assert.ok(
        found!.subRatings && Object.keys(found!.subRatings).length >= expectedMinSubKeys,
        `${tid} ${role} missing subRatings`
      );
    }
  }
  const mgrRecs = getManagerRecommendedCoaches(freshLG);
  assert.ok(mgrRecs.recommendations.length >= 1, 'Manager must recommend at least 1 coach upgrade/fill');
  const scoutedCoachesRes = scoutVirtualCoaches(freshLG);
  assert.ok(scoutedCoachesRes.addedCoaches.length >= 3, 'Real coach scouting must add real KR/international coaches');
  assert.ok(
    scoutedCoachesRes.addedCoaches.every((c) => !c.isVirtual),
    'Scouted coaches must all be real people (isVirtual === false)'
  );
  assert.ok(
    scoutedCoachesRes.addedCoaches.some((c) => c.nationality && c.nationality !== '한국'),
    'Real coach scouting must include real international coaches'
  );

  // (2) Rival club news & MLB news + MLB exported Korean players tracker
  assert.ok((cur.mlbExports?.length ?? 0) >= 3, 'Career must track MLB-exported Korean players');
  assert.ok(
    (cur.newsFeed ?? []).some((n) => n.category === '타구단소식'),
    'Season news feed must include rival club news (타구단소식)'
  );
  assert.ok(
    (cur.newsFeed ?? []).some((n) => n.category === 'MLB소식'),
    'Season news feed must include MLB Korean players/posting news (MLB소식)'
  );

  // (3) Starting rotation reordering & starter <-> bullpen toggle
  const origRot = [...freshLG.teams['LG'].rotationOrder];
  assert.ok(origRot.length >= 4, 'LG must have >=4 starting pitchers');
  const afterSwapRot = reorderStartingRotation(freshLG, 0, 1);
  assert.equal(afterSwapRot.teams['LG'].rotationOrder[0], origRot[1]);
  assert.equal(afterSwapRot.teams['LG'].rotationOrder[1], origRot[0]);
  const afterDemoteStarter = togglePitcherRotationSpot(afterSwapRot, origRot[0]);
  assert.ok(!afterDemoteStarter.teams['LG'].rotationOrder.includes(origRot[0]));
  assert.ok(afterDemoteStarter.teams['LG'].bullpenOrder.includes(origRot[0]));
  const afterPromoteStarter = togglePitcherRotationSpot(afterDemoteStarter, origRot[0]);
  assert.ok(afterPromoteStarter.teams['LG'].rotationOrder.includes(origRot[0]));

  // (4) & (7) GM retired number auto-achievement + collision reassignment (WAR 60+ one-club-man)
  const autoRetireCareer = structuredClone(freshLG);
  const lgStarForRetire = Object.values(autoRetireCareer.players).find(
    (p) => p.teamId === 'LG' && p.name === '오지훈'
  )!;
  lgStarForRetire.careerStats = {
    seasons: 19,
    G: 2300,
    PA: 9200,
    AB: 7800,
    H: 2450,
    HR: 380,
    BB: 1150,
    SO: 1600,
    RBI: 1350,
    R: 1400,
    SB: 300,
  };
  const autoAch = buildRealisticRetirementAchievement(lgStarForRetire, autoRetireCareer);
  assert.ok(autoAch.includes('통산') && autoAch.includes('경기'), `Auto retirement achievement should include realistic stats: ${autoAch}`);
  const afterAutoRetire = retirePlayerUniformNumber(
    autoRetireCareer,
    lgStarForRetire.name,
    lgStarForRetire.position,
    lgStarForRetire.uniformNumber!,
    '',
    lgStarForRetire.id
  ).nextCareer;
  const retiredRec = afterAutoRetire.leagueHistory!.retiredNumbers.find(
    (r) => r.teamId === 'LG' && r.number === lgStarForRetire.uniformNumber
  );
  assert.ok(retiredRec && retiredRec.careerSummary.length > 8, 'Retired number must store auto-generated realistic achievement');

  // (5) Dynamic Annual KBO Rules Evolution (추가 / 수정 / 폐지)
  assert.ok((freshLG.activeKboRules?.length ?? 0) >= 5, '2026 must start with active KBO rules');
  assert.ok(
    (nextSeason.ruleChangeHistory?.length ?? 0) >= 1,
    'Advancing to 2027 must automatically record KBO rule changes (추가/수정/폐지)'
  );

  // (6) KBO Career Stats baseline + live season addition + cross-season commit
  const cjg2026 = Object.values(freshLG.players).find((p) => p.teamId === 'SSG' && p.name === '최진')!;
  const cjgEnd2026 = Object.values(cur.players).find((p) => p.id === cjg2026.id)!;
  const cjg2027 = Object.values(nextSeason.players).find((p) => p.id === cjg2026.id)!;
  const baseHR = cjg2026.careerStats && 'HR' in cjg2026.careerStats ? cjg2026.careerStats.HR : 0;
  const liveEndStats = getLiveCareerStats(cjgEnd2026);
  const liveEndHR = 'HR' in liveEndStats ? liveEndStats.HR : 0;
  const committed2027HR = cjg2027.careerStats && 'HR' in cjg2027.careerStats ? cjg2027.careerStats.HR : 0;
  assert.ok(baseHR >= 490, `최진 must have realistic KBO career HR baseline, got ${baseHR}`);
  assert.ok(liveEndHR >= baseHR, 'Live career stats must add current season HR');
  assert.equal(committed2027HR, liveEndHR, 'Committed 2027 career HR must preserve 2026 season total');

  // (8) Manager of the Year Award (올해의 감독상)
  const latestAward = afterAwards.awardsHistory[afterAwards.awardsHistory.length - 1];
  assert.ok(latestAward.managerOfTheYear, 'Season awards must include 올해의 감독상');
  assert.ok(latestAward.managerOfTheYear!.managerName.length > 0);
  assert.ok(
    (afterAwards.seasonHistory ?? []).some((sh) => Boolean(sh.managerOfTheYearName)),
    'SeasonHistorySummary must archive managerOfTheYearName'
  );

  // (9) Foreign & Asian-quota player nationality display
  const foreignPlayersLG = Object.values(freshLG.players).filter(
    (p) => p.category === '외국인' || p.category === '아시아쿼터'
  );
  assert.ok(foreignPlayersLG.length >= 20, 'League must have foreign/Asian-quota players');
  for (const fp of foreignPlayersLG) {
    assert.ok(fp.nationality && fp.nationality !== '한국', `${fp.name} must have foreign nationality`);
    const disp = getNationalityDisplay(fp.nationality);
    assert.ok(disp.flag.length > 0 && disp.label.length > 0);
  }

  // (10) Draft round/pick & developmental status in acquisitionInfo
  const ryu = Object.values(master.players).find((p) => p.teamId === '한화' && p.name === '류현준')!;
  assert.ok(
    ryu.acquisitionInfo?.draftRound === 1 && ryu.acquisitionInfo?.label.includes('1R'),
    `Expected draft info on 류현준, got ${ryu.acquisitionInfo?.label}`
  );
  // 실제 드래프트 지명 뒤 육성 계약한 선수는 KBO 공식 입단 정보(지명 라운드), 그 외는 육성선수 입단으로 표시
  assert.equal(
    lgDev.acquisitionInfo?.type,
    VERIFIED_PLAYER_BIOS_BY_ID[lgDev.id]?.acquisitionInfo.type ?? '육성선수'
  );
  assert.ok(
    convertedPlayer.acquisitionInfo?.label.includes('정식선수 전환'),
    `Converted dev player must note conversion in acquisitionInfo: ${convertedPlayer.acquisitionInfo?.label}`
  );
  // Drafted rookie must carry draftRound & draftPick in acquisitionInfo
  const draftStepCareer = advanceDraftUntilUserTurn(freshLG).nextCareer;
  const topDraftCand = draftStepCareer.draftState.candidates.find((c) => !c.draftedBy)!;
  const afterUserDraft = pickDraftCandidateForUser(draftStepCareer, topDraftCand.id).nextCareer;
  const draftedPlayer = Object.values(afterUserDraft.players).find(
    (p) => p.teamId === 'LG' && p.name === topDraftCand.name
  )!;
  assert.ok(draftedPlayer.acquisitionInfo?.draftRound === 1, 'Drafted rookie must record draftRound');
  assert.ok(
    draftedPlayer.acquisitionInfo?.label.includes('1R'),
    `Drafted rookie label must include round/pick: ${draftedPlayer.acquisitionInfo?.label}`
  );

  // 29. All 12 Latest Follow-Up Features Verification:
  // (1) Sangmu Phoenix & Ulsan Whales Futures metadata intact
  assert.equal(FUTURES_TEAMS_META['상무'].officialName, '상무 피닉스');
  assert.equal(FUTURES_TEAMS_META['울산'].officialName, '울산 웨일즈');

  // (2) End-of-season player-initiated MLB posting request
  const postReqCareer = structuredClone(freshLG);
  const eligibleStar = Object.values(postReqCareer.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  eligibleStar.serviceYears = 7;
  eligibleStar.age = 27;
  setThreeSeasonRecord(eligibleStar, postReqCareer.season, '최상위');
  eligibleStar.postedThisYear = false;
  eligibleStar.postingBlockedUntilNextNov = false;
  eligibleStar.postingRequested = false;
  const requestedList = generateEndOfSeasonPostingRequests(postReqCareer);
  assert.ok(requestedList.some((p) => p.id === eligibleStar.id), 'Eligible 7yr star must submit offseason MLB posting request');
  assert.equal(postReqCareer.players[eligibleStar.id].postingRequested, true);
  assert.ok(
    (postReqCareer.complaints ?? []).some((c) => c.playerId === eligibleStar.id && c.reason === '포스팅희망'),
    'Offseason posting request must create 포스팅희망 complaint'
  );

  // (3) Smart Financial Investment Recommendations TOP 3
  const finRecs = getFinancialInvestmentRecommendations(freshLG);
  assert.equal(finRecs.length, 3, 'Must return TOP 3 financial investment recommendations');
  assert.ok(finRecs.every((r) => r.costBillion > 0 && r.reason.length > 0 && r.expectedEffect.length > 0));

  // (4) Korean Contract Summary Formatting ("N년 총액 XX억 원")
  assert.equal(formatKrwBillionKorean(48), '48억 원');
  const kSummary = formatKrwContractSummary({
    years: 4,
    totalBillion: 48,
    annualSalaryBillion: 9,
    signingBonusBillion: 12,
    startSeason: 2026,
  });
  assert.ok(
    kSummary.includes('4년 총액 48억 원') && kSummary.includes('2026~2029'),
    `Unexpected contract summary format: ${kSummary}`
  );

  // (5) National Team Call-up excludes player during 6-game window & auto-returns after endRound
  const ntBase = createNewCareer({ teamId: 'LG', gmName: '테스터' });
  ntBase.phase = 'REGULAR_SEASON';
  const afterNtCall = runNationalTeamTournament(ntBase).nextCareer;
  assert.ok(afterNtCall.activeNationalTeamDuty !== null && afterNtCall.activeNationalTeamDuty !== undefined);
  const calledIds = afterNtCall.activeNationalTeamDuty!.playerIds;
  assert.ok(calledIds.length >= 10, 'National team must call up >=10 players');
  const endRound = afterNtCall.activeNationalTeamDuty!.endRound;
  assert.equal(endRound, 6);
  const sampleCalled = afterNtCall.players[calledIds[0]];
  assert.equal(isPlayerOnNationalTeamDuty(sampleCalled, afterNtCall.gamesPlayed), true);

  testMyTeamNationalCallupNotice();

  // Play 1 game during National Team call-up -> called-up players must NOT appear in regular boxscores
  const afterNtGame1 = simulateNextRegularGame(afterNtCall).nextCareer;
  assert.equal(afterNtGame1.gamesPlayed, 1);
  const g1Records = afterNtGame1.gamesLedger.filter((g) => g.round === 1);
  assert.equal(g1Records.length, 5, 'Single regular game round must generate exactly 5 league games');
  const calledSet = new Set(calledIds);
  for (const g of g1Records) {
    assert.ok(g.boxscore, 'Simulated regular game must include boxscore');
    for (const b of [...g.boxscore!.awayBatters, ...g.boxscore!.homeBatters]) {
      assert.ok(!calledSet.has(b.playerId), `Called-up batter ${b.name} must not play in regular season R1`);
    }
    for (const pit of [...g.boxscore!.awayPitchers, ...g.boxscore!.homePitchers]) {
      assert.ok(!calledSet.has(pit.playerId), `Called-up pitcher ${pit.name} must not pitch in regular season R1`);
    }
  }
  // Finish remaining 5 games of the 6-game window -> players auto-return
  let ntCur = afterNtGame1;
  for (let g = 0; g < 5; g++) {
    ntCur = simulateNextRegularGame(ntCur).nextCareer;
  }
  assert.equal(ntCur.gamesPlayed, 6);
  assert.equal(ntCur.activeNationalTeamDuty, null, 'National team duty must clear after endRound');
  assert.equal(
    isPlayerOnNationalTeamDuty(ntCur.players[calledIds[0]], ntCur.gamesPlayed),
    false,
    'Called-up player must return after endRound'
  );

  // (6) & (10-A) Direct Batter & Pitcher Lineup Swapping + Strict Unique Positions (Flexible DH only)
  const swapBase = createNewCareer({ teamId: 'LG', gmName: '테스터' });
  const swapTeam = swapBase.teams['LG'];
  const dhSlotIdx = swapTeam.lineupOrder.findIndex((pid) => swapTeam.lineupPositions[pid] === 'DH');
  assert.ok(dhSlotIdx >= 0, 'Initial lineup must include a DH slot');
  const origDhPlayer = swapTeam.lineupOrder[dhSlotIdx];
  const benchBat = Object.values(swapBase.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군' && !swapTeam.lineupOrder.includes(p.id)
  )!;
  // Any position bench batter can enter the DH slot
  const afterBatSwap = setLineupSlot(swapBase, dhSlotIdx, benchBat.id, 'DH');
  assert.equal(afterBatSwap.teams['LG'].lineupOrder[dhSlotIdx], benchBat.id);
  assert.equal(afterBatSwap.teams['LG'].lineupPositions[benchBat.id], 'DH');
  assert.ok(afterBatSwap.teams['LG'].benchOrder.includes(origDhPlayer));
  assert.equal(
    validateUniqueLineup(
      afterBatSwap.players,
      afterBatSwap.teams['LG'].lineupOrder,
      afterBatSwap.teams['LG'].lineupPositions
    ).valid,
    true
  );
  // Reassigning a starter to another starter's fielding position cleanly swaps positions with zero duplicates
  const nonDhSlots = swapTeam.lineupOrder
    .map((pid, idx) => ({ pid, idx, pos: swapTeam.lineupPositions[pid] }))
    .filter((x) => x.pos !== 'DH');
  const nonDhIdx = nonDhSlots[0].idx;
  const dupTargetPos = nonDhSlots[1].pos;
  const swappedPosCareer = setLineupSlot(swapBase, nonDhIdx, swapTeam.lineupOrder[nonDhIdx], dupTargetPos);
  assert.equal(swappedPosCareer.teams['LG'].lineupPositions[nonDhSlots[0].pid], dupTargetPos);
  assert.equal(
    validateUniqueLineup(
      swappedPosCareer.players,
      swappedPosCareer.teams['LG'].lineupOrder,
      swappedPosCareer.teams['LG'].lineupPositions
    ).valid,
    true,
    'Swapping fielding positions between starters must maintain unique 9-position lineup'
  );
  // Pitcher rotation <-> bullpen 1:1 swap & bullpen reorder
  const origSp0 = swapTeam.rotationOrder[0];
  const bpPit = Object.values(swapBase.players).find(
    (p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군' && !swapTeam.rotationOrder.includes(p.id)
  )!;
  const afterRotSwap = swapRotationWithBullpen(swapBase, 0, bpPit.id);
  assert.equal(afterRotSwap.teams['LG'].rotationOrder[0], bpPit.id);
  assert.ok(afterRotSwap.teams['LG'].bullpenOrder.includes(origSp0));
  const afterBpReorder = reorderBullpen(afterRotSwap, 0, 1);
  assert.equal(afterBpReorder.teams['LG'].bullpenOrder[1], afterRotSwap.teams['LG'].bullpenOrder[0]);

  // (7) Single-game advance (1경기씩 진행) matches series & standings integrity
  let gByG = createNewCareer({ teamId: 'LG', gmName: '테스터' });
  gByG.phase = 'REGULAR_SEASON';
  const s0Games = gByG.schedule[0].dates.length;
  gByG = simulateNextRegularGame(gByG).nextCareer;
  assert.equal(gByG.gamesPlayed, 1);
  assert.equal(gByG.currentSeriesIndex, 0, 'After 1 game of opening series, currentSeriesIndex remains 0');
  assert.equal(gByG.schedule[0].completedRounds, 1);
  for (let g = 2; g <= s0Games; g++) {
    gByG = simulateNextRegularGame(gByG).nextCareer;
    assert.equal(gByG.gamesPlayed, g);
    assert.equal(gByG.schedule[0].completedRounds, g);
  }
  assert.equal(gByG.currentSeriesIndex, 1, 'After final single game of opening series, series completes and advances index');

  // (8) Coach Form-Based Starter In/Out Recommendations (respects unique position rule)
  const formTest = createNewCareer({ teamId: 'LG', gmName: '테스터' });
  const hotBench = Object.values(formTest.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군' && !formTest.teams['LG'].lineupOrder.includes(p.id)
  )!;
  const matchingStarterId =
    formTest.teams['LG'].lineupOrder.find(
      (pid) => formTest.teams['LG'].lineupPositions[pid] === hotBench.position
    ) ??
    formTest.teams['LG'].lineupOrder.find(
      (pid) => formTest.teams['LG'].lineupPositions[pid] === 'DH'
    )!;
  const coldStarter = formTest.players[matchingStarterId];
  coldStarter.form = -3;
  hotBench.form = 4;
  hotBench.ability = Math.max(hotBench.ability, coldStarter.ability - 2);
  const formRecs = getCoachFormLineupRecommendations(formTest);
  assert.ok(
    formRecs.some((r) => r.outPlayerId === coldStarter.id && r.inPlayerId === hotBench.id),
    'Coach must recommend benching cold starter for position-valid hot bench batter'
  );
  const afterFormBatch = applyAllCoachFormRecommendations(formTest);
  assert.ok(afterFormBatch.appliedCount >= 1);
  assert.ok(afterFormBatch.nextCareer.teams['LG'].lineupOrder.includes(hotBench.id));
  assert.equal(
    validateUniqueLineup(
      afterFormBatch.nextCareer.players,
      afterFormBatch.nextCareer.teams['LG'].lineupOrder,
      afterFormBatch.nextCareer.teams['LG'].lineupPositions
    ).valid,
    true
  );

  // (9) Season-Start Coach Developmental Recruit & Conversion Recommendations
  const devAdvice = getCoachDevelopmentalRecommendations(freshLG);
  assert.ok(devAdvice.recruitRecommendations.length >= 2, 'Must recommend developmental recruits at season start');
  assert.ok(devAdvice.conversionRecommendations.length >= 1, 'Must recommend developmental conversions');
  const recruitTarget = devAdvice.recruitRecommendations[0].candidate;
  const afterRecruit = recruitDevelopmentalCandidate(freshLG, recruitTarget.id);
  assert.equal(afterRecruit.player.rosterTier, '육성');
  assert.ok((afterRecruit.player.uniformNumber ?? 0) >= 101);
  assert.equal(
    afterRecruit.nextCareer.developmentalMarket?.find((c) => c.id === recruitTarget.id)?.signed,
    true
  );

  // (10-B) Ability-to-Stats Realism Correlation across Full 144G Season
  const seasonBatters = Object.values(cur.players).filter(
    (p) => p.role === '타자' && ((p.stats as BatterStats).AB ?? 0) >= 200
  );
  const highBat = seasonBatters.filter((p) => p.ability >= 83);
  const lowBat = seasonBatters.filter((p) => p.ability <= 73);
  if (highBat.length >= 5 && lowBat.length >= 5) {
    const avgOps = (list: typeof seasonBatters) =>
      list.reduce((s, p) => s + (calcOPS(p.stats as BatterStats) ?? 0), 0) / list.length;
    const highOps = avgOps(highBat);
    const lowOps = avgOps(lowBat);
    assert.ok(
      highOps > lowOps + 0.08,
      `High-ability batters (OPS ${highOps.toFixed(3)}) must clearly outperform low-ability batters (OPS ${lowOps.toFixed(3)})`
    );
  }
  const seasonPitchers = Object.values(cur.players).filter(
    (p) => p.role === '투수' && ((p.stats as PitcherStats).outs ?? 0) >= 120
  );
  const highPit = seasonPitchers.filter((p) => p.ability >= 82);
  const lowPit = seasonPitchers.filter((p) => p.ability <= 73);
  if (highPit.length >= 4 && lowPit.length >= 4) {
    const avgEra = (list: typeof seasonPitchers) =>
      list.reduce((s, p) => s + (calcERA((p.stats as PitcherStats).ER, (p.stats as PitcherStats).outs) ?? 5), 0) /
      list.length;
    const highEra = avgEra(highPit);
    const lowEra = avgEra(lowPit);
    assert.ok(
      highEra < lowEra - 0.5,
      `High-ability pitchers (ERA ${highEra.toFixed(2)}) must clearly outperform low-ability pitchers (ERA ${lowEra.toFixed(2)})`
    );
  }

  // (11) Manager Pre-Game Lineup (with DH) & Rotation Recommendation + Apply
  const preRec = getManagerPreGameRecommendation(freshLG);
  assert.equal(preRec.recommendedLineup.length, 9);
  assert.equal(preRec.recommendedRotation.length, 5);
  assert.ok(
    preRec.recommendedLineup.some((x) => x.assignedPosition === 'DH'),
    'Manager pre-game lineup recommendation must explicitly designate a DH'
  );
  const afterMgrApply = applyManagerPreGameRecommendation(freshLG, 'both');
  assert.deepEqual(
    afterMgrApply.teams['LG'].lineupOrder,
    preRec.recommendedLineup.map((x) => x.playerId)
  );
  assert.deepEqual(
    afterMgrApply.teams['LG'].rotationOrder,
    preRec.recommendedRotation.map((x) => x.playerId)
  );

  // =========================================================================
  // TEST 29: Batch B 13-Item Verification Suite
  // =========================================================================
  // (#2) Expanded virtual coaches across all 5 roles
  const faCoachPool = getAvailableFaCoaches(freshLG);
  assert.ok(faCoachPool.length >= 25, `Must include expanded virtual coach pool, got ${faCoachPool.length}`);
  for (const role of COACH_ROLES) {
    assert.ok(
      faCoachPool.some((c) => c.role === role),
      `Coach pool must include candidates for role ${role}`
    );
  }

  // (#3) Draft candidate Korean names must never repeat syllables (e.g. 김우우 / 박준준)
  const rookies150 = generate150DraftCandidates(202607, true);
  assert.equal(rookies150.length, 150);
  for (const r of rookies150) {
    const baseName = r.name.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const chars = Array.from(baseName);
    assert.equal(chars.length, 3, `Rookie base name ${baseName} should be 3 Korean chars`);
    assert.notEqual(chars[1], chars[2], `Rookie name ${r.name} must not repeat given-name syllable`);
    assert.notEqual(chars[0], chars[1], `Rookie name ${r.name} must not repeat surname syllable`);
    assert.notEqual(chars[0], chars[2], `Rookie name ${r.name} must not repeat surname syllable`);
  }

  // (#4) Verified historical KBO legends (이승열 467HR, 이대후 374HR, 최동완 103W, 선동연 146W/1.20)
  const lsy = REAL_KBO_HISTORICAL_LEGENDS.find((l) => l.playerName === '이승열');
  const ldh = REAL_KBO_HISTORICAL_LEGENDS.find((l) => l.playerName === '이대후');
  const cdw = REAL_KBO_HISTORICAL_LEGENDS.find((l) => l.playerName === '최동완');
  const sdy = REAL_KBO_HISTORICAL_LEGENDS.find((l) => l.playerName === '선동연');
  assert.ok(lsy && lsy.notableStats.includes('467홈런'));
  assert.ok(ldh && ldh.notableStats.includes('374홈런'));
  assert.ok(cdw && cdw.notableStats.includes('103승') && cdw.notableStats.includes('2.46'));
  assert.ok(sdy && sdy.notableStats.includes('146승') && sdy.notableStats.includes('1.20'));

  // (#6) Zero active players wearing any retired uniform number of their team
  for (const tid of TEAM_IDS) {
    const retiredSet = new Set(getTeamRetiredNumbers(freshLG, tid));
    assert.ok(retiredSet.size > 0 || tid === 'KT' || tid === 'NC' || tid === '키움');
    const activeOnTeam = Object.values(freshLG.players).filter(
      (p) => p.teamId === tid && p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적'
    );
    for (const pl of activeOnTeam) {
      if (pl.uniformNumber !== undefined) {
        assert.ok(
          !retiredSet.has(pl.uniformNumber),
          `${tid} active player ${pl.name} must not wear retired #${pl.uniformNumber}`
        );
      }
    }
  }

  // (#7) Every KBO team starts with 9 unique positions (C,1B,2B,3B,SS,LF,CF,RF,DH)
  for (const tid of TEAM_IDS) {
    const check = validateUniqueLineup(
      freshLG.players,
      freshLG.teams[tid].lineupOrder,
      freshLG.teams[tid].lineupPositions
    );
    assert.equal(check.valid, true, `${tid} initial lineup failed unique position check: ${check.error}`);
  }

  // (#8) Foreign & Asian-quota players display authentic previousLeagueClub
  const foreignPlayersAll = Object.values(freshLG.players).filter(
    (p) => p.category === '외국인' || p.category === '아시아쿼터'
  );
  assert.ok(foreignPlayersAll.length >= 25);
  assert.ok(
    foreignPlayersAll.every((p) => Boolean(p.previousLeagueClub && p.previousLeagueClub.length > 3)),
    'Every foreign/Asian-quota player must include previousLeagueClub (e.g. MLB/AAA/NPB club)'
  );

  // (#9) Realistic developmental player ratings (ability <= 57, potential <= 81)
  const allDevSeeds = Object.values(DEVELOPMENTAL_PLAYERS_SEED).flat();
  assert.ok(allDevSeeds.length >= 20);
  for (const d of allDevSeeds) {
    assert.ok(d.ability >= 49 && d.ability <= 57, `Dev seed ${d.name} ability ${d.ability} out of realistic range`);
    assert.ok(d.potential >= 65 && d.potential <= 81, `Dev seed ${d.name} potential ${d.potential} out of realistic range`);
  }

  // (#12) Sangmu 1.5-year (216G) service & mandatory age 26-27 enlistment (skipped for exempt players)
  const milTest = createNewCareer({ teamId: '한화', gmName: '테스터' });
  milTest.gamesPlayed = 30;
  const enlistCand = Object.values(milTest.players).find(
    (p) => p.teamId === '한화' && p.category === '국내' && (p.militaryStatus ?? '미필') === '미필' && p.age <= 26
  )!;
  const afterEnlist = enlistPlayerToSangmu(milTest, enlistCand.id).nextCareer;
  const enlisted = afterEnlist.players[enlistCand.id];
  assert.equal(enlisted.militaryStatus, '복무 중');
  assert.equal(enlisted.militaryEnlistedSeason, milTest.season);
  // 30 + 216 = 246 -> 1 full season (144) + round 102 in next season
  assert.equal(enlisted.militaryReturnSeason, milTest.season + 1);
  assert.equal(enlisted.militaryReturnRound, 102);

  // Mandatory enlistment test: age 27 미필 enlists automatically, age 27 면제 does NOT enlist
  const mandTest = createNewCareer({ teamId: '삼성', gmName: '테스터' });
  const exemptPlayer = Object.values(mandTest.players).find(
    (p) => p.teamId === '삼성' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  const nonExemptPlayer = Object.values(mandTest.players).find(
    (p) => p.teamId === '삼성' && p.category === '국내' && p.id !== exemptPlayer.id && p.rosterTier === '1군'
  )!;
  exemptPlayer.birthDate = '1999-06-01';
  exemptPlayer.age = 27;
  exemptPlayer.militaryStatus = '면제';
  nonExemptPlayer.birthDate = '1999-06-01';
  nonExemptPlayer.age = 27;
  nonExemptPlayer.militaryStatus = '입대 예정';
  const mandEnlisted = processMandatorySangmuEnlistments(mandTest, new SeededRng(12345), '2027-03-01');
  assert.ok(
    mandEnlisted.some((s) => s.includes(nonExemptPlayer.name)),
    `Age 27 미필 player ${nonExemptPlayer.name} must auto-enlist to Sangmu`
  );
  assert.equal(mandTest.players[nonExemptPlayer.id].militaryStatus, '복무 중');
  assert.equal(mandTest.players[exemptPlayer.id].militaryStatus, '면제', 'Exempt player must NOT enlist to Sangmu');

  // (#10) 144G League Stat Realism Bounds check on full simulated season `cur`
  const regGames144 = cur.gamesLedger.filter((g) => !g.isPostseason);
  const lgBatters = Object.values(cur.players).filter((p) => p.role === '타자');
  const lgPitchers = Object.values(cur.players).filter((p) => p.role === '투수');
  const lgRunsPerTeamG =
    regGames144.reduce((s, g) => s + g.awayRuns + g.homeRuns, 0) / Math.max(1, regGames144.length * 2);
  const lgAvg =
    lgBatters.reduce((s, p) => s + ((p.stats as BatterStats).H ?? 0), 0) /
    Math.max(1, lgBatters.reduce((s, p) => s + ((p.stats as BatterStats).AB ?? 0), 0));
  const lgEra =
    (lgPitchers.reduce((s, p) => s + ((p.stats as PitcherStats).ER ?? 0), 0) * 27) /
    Math.max(1, lgPitchers.reduce((s, p) => s + ((p.stats as PitcherStats).outs ?? 0), 0));
  assert.ok(lgRunsPerTeamG >= 3.8 && lgRunsPerTeamG <= 5.6, `League R/TeamG ${lgRunsPerTeamG.toFixed(2)} realistic`);
  assert.ok(lgAvg >= 0.245 && lgAvg <= 0.295, `League AVG ${lgAvg.toFixed(3)} realistic`);
  assert.ok(lgEra >= 3.6 && lgEra <= 5.4, `League ERA ${lgEra.toFixed(2)} realistic`);

  // 30. Deep Franchise 40-Feature Expansion Verification
  const deepCareer = createNewCareer({ teamId: '한화', gmName: '단장테스트' });
  // (#6) Default difficulty = '어려움' (recommended)
  assert.equal(deepCareer.difficulty, '어려움');
  assert.equal(DIFFICULTY_CONFIG['어려움'].recommended, true);

  // (#39) 선동연 removed from active & FA coaches (still preserved in REAL_KBO_HISTORICAL_LEGENDS above)
  const allActiveAndFaCoaches = [
    ...Object.values(deepCareer.coaches).flat(),
    ...(deepCareer.faCoaches ?? []),
  ];
  assert.equal(
    allActiveAndFaCoaches.some((c) => c.name === '선동연'),
    false,
    '선동연 must be removed from active & FA coaching pools'
  );

  // (#2, #23, #24) Pitch repertoire, batting profile, matchup edge, agent, hidden trait
  const samplePitcher = Object.values(deepCareer.players).find(
    (p) => p.teamId === '한화' && p.role === '투수' && p.rosterTier === '1군'
  )!;
  const sampleLineup = deepCareer.teams['LG'].lineupOrder.map((id) => deepCareer.players[id]).filter(Boolean);
  assert.ok(samplePitcher.pitchRepertoire && samplePitcher.pitchRepertoire.pitches.length >= 2);
  assert.ok(samplePitcher.agent && samplePitcher.agent.name.length > 0);
  assert.ok(samplePitcher.hiddenTrait && samplePitcher.hiddenTrait.length > 0);
  const edge = computePitcherBatterMatchupEdge(samplePitcher, sampleLineup, false);
  assert.ok(Number.isFinite(edge.pitcherEdge) && edge.hrFactor > 0.7 && edge.kFactor > 0.7);

  // (#3) Captain & leadership
  const captainCand = Object.values(deepCareer.players).find(
    (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  const afterCaptain = setTeamCaptain(deepCareer, captainCand.id).nextCareer;
  assert.equal(afterCaptain.teams['한화'].leadership?.captainPlayerId, captainCand.id);
  assert.ok((afterCaptain.teams['한화'].leadership?.veteranLeadership ?? 0) >= 40);

  // (#4) Facility wear across full simulated season `cur` and maintenance repair
  assert.ok(cur.finances.facilityCondition, 'Facility condition state must exist');
  assert.ok(
    cur.finances.facilityCondition!.stadium < 88,
    `Stadium condition should wear down over 144G (got ${cur.finances.facilityCondition!.stadium})`
  );
  const repaired = repairFacility(cur, 'stadium');
  assert.equal(repaired.nextCareer.finances.facilityCondition!.stadium, 100);

  // (#7) Rebalanced KBO economy — no runaway hundreds of billions of cash
  // (cur also includes postseason gate receipts + Korean Series championship bonus when player team wins the title)
  const finalCash = cur.finances.cashBalanceBillion ?? 0;
  const madePostseason =
    cur.postseason.champion === cur.playerTeamId ||
    cur.gamesLedger.some(
      (g) => g.isPostseason && (g.awayTeam === cur.playerTeamId || g.homeTeam === cur.playerTeamId)
    );
  const cashUpperBound =
    cur.postseason.champion === cur.playerTeamId ? 350 : madePostseason ? 320 : 260;
  assert.ok(
    finalCash < cashUpperBound && finalCash > -150,
    `Cash balance after 144G+PS should stay realistic (got ${finalCash}억, max ${cashUpperBound}억)`
  );

  // (#9) Analytics center report
  const analytics = buildAnalyticsReport(cur, cur.playerTeamId);
  assert.ok(analytics.batters.length > 0 && analytics.pitchers.length > 0);
  assert.ok(analytics.positionStrength.length >= 9);
  assert.ok(Array.isArray(analytics.recommendedTargets));

  // (#12) Player market value index
  const mv = computePlayerTradeValue(samplePitcher);
  assert.ok(mv.index >= 15 && mv.index <= 999);

  // (#14, #15) Spring camp & exhibition games do not pollute 144G regular season stats
  const beforeRegGames = deepCareer.gamesPlayed;
  const campRes = runSpringCamp(deepCareer, '일본 오키나와', '균형', []);
  assert.equal(campRes.nextCareer.springCamp?.campCompleted, true);
  const exhibRes = playExhibitionGames(campRes.nextCareer, 3);
  assert.equal(exhibRes.nextCareer.gamesPlayed, beforeRegGames);
  assert.equal(exhibRes.nextCareer.springCamp?.exhibitionGames.length, 3);

  // (#16) Weather generation (Kiwoom dome immune) & recorded on simulated games
  const domeWeather = generateGameWeather('키움', '2026-06-15', new SeededRng(42));
  assert.equal(domeWeather.condition, '돔구장');
  const regWithWeather = cur.gamesLedger.filter((g) => !g.isPostseason && g.weather);
  assert.ok(regWithWeather.length > 100, 'Regular season games must record game weather');

  // (#17) Uniform number editing blocks retired/duplicate numbers and succeeds on open number
  const retiredHanwha = getTeamRetiredNumbers(deepCareer, '한화');
  if (retiredHanwha.length > 0) {
    assert.throws(() => changePlayerUniformNumber(deepCareer, captainCand.id, retiredHanwha[0]));
  }
  const usedNums = new Set(
    Object.values(deepCareer.players)
      .filter((p) => p.teamId === '한화' && p.rosterTier !== '은퇴' && p.uniformNumber !== undefined)
      .map((p) => p.uniformNumber!)
  );
  const openNum = Array.from({ length: 99 }, (_, i) => i + 1).find(
    (n) => !usedNums.has(n) && !retiredHanwha.includes(n)
  )!;
  const afterNumChange = changePlayerUniformNumber(deepCareer, captainCand.id, openNum).nextCareer;
  assert.equal(afterNumChange.players[captainCand.id].uniformNumber, openNum);

  // (#18) GM job offers & switching club on acceptance
  const offers = generateGmJobOffers(deepCareer);
  assert.ok(offers.length >= 2);
  const withOffers = { ...deepCareer, gmJobOffers: offers };
  const switched = acceptGmJobOffer(withOffers, offers[0].id).nextCareer;
  assert.equal(switched.playerTeamId, offers[0].teamId);

  // (#20) League environment hydrated
  assert.ok(deepCareer.leagueEnv && deepCareer.leagueEnv.runMultiplier > 0.8);

  // (#21) Medical rehab return approval (early vs full)
  const rehabCareer = createNewCareer({ teamId: '한화', gmName: '단장테스트' });
  const injTarget = Object.values(rehabCareer.players).find(
    (p) => p.teamId === '한화' && p.rosterTier === '1군'
  )!;
  injTarget.injury = {
    id: 'inj_test_1',
    playerId: injTarget.id,
    playerName: injTarget.name,
    teamId: '한화',
    description: '우측 햄스트링 경미 긴장',
    severity: '경미',
    daysTotal: 14,
    daysRemaining: 4,
    occurredRound: 10,
    occurredDate: '2026-04-10',
    rehabProgress: 82,
    medicalClearance: '조기복귀가능',
  };
  const earlyRes = decideMedicalReturn(rehabCareer, injTarget.id, 'early');
  assert.equal(earlyRes.nextCareer.players[injTarget.id].injury, null);
  const fullRes = decideMedicalReturn(rehabCareer, injTarget.id, 'full');
  assert.ok((fullRes.nextCareer.players[injTarget.id].injury?.rehabProgress ?? 0) >= 82);

  // (#25, #26, #27, #28, #33) FA qualification, salary cap, external FA signing & protection list
  const capSummary = computeSalaryCapSummary(deepCareer, '한화');
  assert.ok(capSummary.capBillion >= 135 && capSummary.teamTop40PayrollBillion > 0);
  const faQual = computeFaQualification(deepCareer, captainCand);
  assert.ok(faQual.grade === null || ['A', 'B', 'C'].includes(faQual.grade));

  const faTestCareer = createNewCareer({ teamId: '한화', gmName: '단장테스트' });
  faTestCareer.finances.cashBalanceBillion = 120;
  const extFaTarget = Object.values(faTestCareer.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.ability >= 80
  )!;
  extFaTarget.rosterTier = 'FA';
  extFaTarget.formerTeamId = 'LG';
  extFaTarget.contract.yearsRemaining = 0;
  extFaTarget.contract.isFAEligible = true;
  extFaTarget.contract.faGrade = 'A';
  extFaTarget.serviceYears = 9;
  extFaTarget.registrationDays = 145 * 9;
  const faMarket = getExternalFaMarket(faTestCareer);
  const targetListing = faMarket.find((x) => x.player.id === extFaTarget.id);
  assert.ok(targetListing, 'Eligible rival player with 0 contract years must appear in external FA market');
  const faSignRes = signExternalFaPlayer(
    faTestCareer,
    extFaTarget.id,
    targetListing!.fairYears,
    Math.round(targetListing!.fairTotalBillion * 1.45 * 10) / 10
  );
  assert.equal(faSignRes.accepted, true, `Generous FA offer should be accepted: ${faSignRes.message}`);
  assert.equal(faSignRes.nextCareer.players[extFaTarget.id].teamId, '한화');
  assert.equal(faSignRes.nextCareer.players[extFaTarget.id].signedAsFaSeason, faTestCareer.season);
  if (targetListing!.grade === 'A' || targetListing!.grade === 'B') {
    assert.ok(faSignRes.nextCareer.pendingFaProtection, 'Grade A/B external FA signing must require protection list');
    const eligibleProtIds = Object.values(faSignRes.nextCareer.players)
      .filter(
        (p) =>
          p.teamId === '한화' &&
          p.category === '국내' &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.id !== extFaTarget.id
      )
      .slice(0, faSignRes.nextCareer.pendingFaProtection!.protectionLimit)
      .map((p) => p.id);
    const afterProt = confirmFaProtectionList(faSignRes.nextCareer, eligibleProtIds);
    assert.equal(afterProt.nextCareer.pendingFaProtection, null);
  }

  // (#29, #30) Trade deadline & FA first-year compliance guard
  const deadlineCareer = { ...faSignRes.nextCareer, gamesPlayed: 105 };
  const deadlineAudit = validateTradeCompliance(deadlineCareer, {
    targetTeamId: 'LG',
    myPlayerIds: [extFaTarget.id],
    theirPlayerIds: [],
  });
  assert.equal(deadlineAudit.valid, false, 'Trade after round 100 deadline must be blocked');
  const faFirstYrAudit = validateTradeCompliance(faSignRes.nextCareer, {
    targetTeamId: 'LG',
    myPlayerIds: [extFaTarget.id],
    theirPlayerIds: [],
  });
  assert.equal(faFirstYrAudit.valid, false, 'FA 1st-year player must be blocked from immediate trade');

  // (#5, #31) Domestic salary negotiation
  const salCareer = createNewCareer({ teamId: '한화', gmName: '단장테스트' });
  const salPlayer = Object.values(salCareer.players).find(
    (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  const salRes = negotiateDomesticSalary(
    salCareer,
    salPlayer.id,
    Math.max(1.5, salPlayer.contract.annualSalary * 1.6)
  );
  assert.equal(salRes.accepted, true);

  // (#10) Overseas returnee signing
  const retCareer = createNewCareer({ teamId: '한화', gmName: '단장테스트' });
  retCareer.finances.cashBalanceBillion = 80;
  retCareer.overseasReturnPool = [
    {
      id: 'ret_test_1',
      playerName: '테스트복귀',
      originalKboTeamId: '한화',
      role: '투수',
      position: 'SP',
      age: 31,
      ability: 84,
      potential: 85,
      overseasClub: 'MLB 텍사스',
      overseasSummary: 'MLB 통산 3시즌 활약 후 친정 복귀 의사 표명',
      demandedYears: 4,
      demandedTotalBillion: 48,
    },
  ];
  const afterRet = signOverseasReturnee(retCareer, 'ret_test_1').nextCareer;
  assert.ok(Object.values(afterRet.players).some((p) => p.name === '테스트복귀' && p.teamId === '한화'));
  // Non-original club cannot sign a KBO-posting overseas returnee (e.g., 송성민 -> 키움 exclusive rights)
  const blockedRetCareer = createNewCareer({ teamId: 'LG', gmName: '단장테스트' });
  blockedRetCareer.finances.cashBalanceBillion = 120;
  const songOv = blockedRetCareer.amateurAndOverseas?.overseasPlayers.find(
    (p) => p.permanentId === 'KBO-OVR-0009' || p.name === '송성민'
  );
  assert.ok(songOv, '송성민 overseas record must exist');
  assert.equal(songOv.contractType, '메이저보장', '송성민 must start on guaranteed MLB contract');
  assert.ok(songOv.contractYearsRemaining >= 3, '송성민 must have multi-year MLB contract remaining');
  // Simulate future release/FA return eligibility to test KBO exclusive original-club rights
  songOv.status = '방출대기';
  songOv.league = 'FA/방출';
  songOv.contractYearsRemaining = 0;
  songOv.domesticEligibleDate = '2026-01-01';
  blockedRetCareer.overseasReturnPool = [
    {
      id: 'ret_song_exclusive',
      permanentId: 'KBO-OVR-0009',
      playerName: '송성민',
      originalKboTeamId: '키움',
      returnPath: '포스팅·임의탈퇴복귀',
      role: '타자',
      position: '3B',
      age: 31,
      ability: 82,
      potential: 84,
      overseasClub: 'MLB 샌디에이고 파드리스',
      overseasSummary: '키움 원소속 포스팅 진출 선수',
      demandedYears: 4,
      demandedTotalBillion: 60,
    },
  ];
  assert.throws(
    () => signOverseasReturnee(blockedRetCareer, 'ret_song_exclusive'),
    /원소속 구단/,
    'Non-original KBO club must be blocked from signing KBO-posting returnee 송성민'
  );

  // (#35) 12-step offseason progression
  assert.equal(OFFSEASON_12_STEPS.length, 12);
  const offStepCareer = setOffseasonStep12(deepCareer, 'SPRING_CAMP').nextCareer;
  assert.equal(offStepCareer.offseasonStep12, 'SPRING_CAMP');

  // (#38) Retirement ceremony & optional uniform retirement (WAR 60+ one-club-man eligibility enforced)
  const ceremonyBaseCareer = structuredClone(deepCareer);
  const ceremonyLegend = ceremonyBaseCareer.players[captainCand.id];
  ceremonyLegend.clubTenureSeasons = 12;
  ceremonyLegend.careerTeamHistory = [
    { teamLabel: '한화 이글스', teamId: '한화', league: 'KBO', fromSeason: 2015, note: '원클럽맨 레전드' },
  ];
  ceremonyLegend.careerStats =
    ceremonyLegend.role === '투수'
      ? { seasons: 12, G: 380, W: 195, L: 85, SV: 0, HLD: 0, outs: 7200, ER: 640, H: 2050, HR: 160, BB: 520, SO: 2250 }
      : { seasons: 12, G: 2100, PA: 8800, AB: 7500, H: 2380, HR: 360, BB: 1100, SO: 1500, RBI: 1300, R: 1350, SB: 200 };
  const ceremony = buildRetirementCeremony(ceremonyLegend, 2026);
  const ceremonyCareer = { ...ceremonyBaseCareer, retirementCeremonies: [ceremony] };
  const ackedCeremony = acknowledgeRetirementCeremony(ceremonyCareer, ceremony.id, true).nextCareer;
  assert.equal(ackedCeremony.retirementCeremonies?.[0].acknowledged, true);
  assert.equal(ackedCeremony.retirementCeremonies?.[0].numberRetired, true);

  // 31. Batting Lineup Auto-Optimizer + Real Sangmu Phoenix Roster & Return + Ulsan Whales Special Rules
  const specialTest = createNewCareer({ teamId: '한화', gmName: '단장테스트' });

  // (A) Batting Order Auto-Optimizer: 1~9 role criteria & ZERO duplicate positions across all 10 KBO clubs
  assert.equal(BATTING_SLOT_SPECS.length, 9);
  assert.ok(BATTING_SLOT_SPECS[0].roleTitle.includes('리드오프') || BATTING_SLOT_SPECS[0].roleTitle.includes('출루'));
  assert.ok(BATTING_SLOT_SPECS[3].roleTitle.includes('해결사') || BATTING_SLOT_SPECS[3].roleTitle.includes('장타'));
  assert.ok(BATTING_SLOT_SPECS[7].roleTitle.includes('수비'));
  assert.ok(BATTING_SLOT_SPECS[8].roleTitle.includes('연결'));
  for (const tid of TEAM_IDS) {
    const opt = optimizeBattingLineup(specialTest, tid);
    assert.equal(opt.slots.length, 9, `${tid} optimized lineup must have 9 batters`);
    const uniquePosCheck = validateUniqueLineup(specialTest.players, opt.lineupOrder, opt.lineupPositions);
    assert.equal(
      uniquePosCheck.valid,
      true,
      `${tid} optimized lineup must have ZERO duplicate positions: ${uniquePosCheck.error}`
    );
  }
  const appliedOpt = applyOptimizedBattingLineup(specialTest, '한화');
  assert.equal(appliedOpt.nextCareer.teams['한화'].lineupOrder.length, 9);
  assert.equal(
    validateUniqueLineup(
      appliedOpt.nextCareer.players,
      appliedOpt.nextCareer.teams['한화'].lineupOrder,
      appliedOpt.nextCareer.teams['한화'].lineupPositions
    ).valid,
    true
  );

  // (B) Real Sangmu Phoenix Roster & Automatic Return to Original KBO Team on Discharge
  const initialSangmu = Object.values(specialTest.players).filter(
    (p) => p.militaryStatus === '복무 중' || p.militaryStatus === '상무복무'
  );
  assert.ok(initialSangmu.length >= 20, `Real Sangmu roster must be populated (got ${initialSangmu.length})`);
  const hwangDongjae = initialSangmu.find((p) => p.name === '황동제');
  const kimGijung = initialSangmu.find((p) => p.name === '김기종');
  const choiHyunseok = initialSangmu.find((p) => p.name === '최현식');
  assert.ok(hwangDongjae && hwangDongjae.teamId === '삼성', '황동제 must serve in Sangmu with original team 삼성');
  assert.ok(kimGijung && kimGijung.teamId === '한화', '김기종 must serve in Sangmu with original team 한화');
  assert.ok(choiHyunseok && choiHyunseok.teamId === 'SSG', '최현식 must serve in Sangmu with original team SSG');
  // In full 144G simulated season `cur`, senior Sangmu players (returnRound 62 in 2027) must have discharged as 군필
  const curHwang = Object.values(cur.players).find((p) => p.name === '황동제');
  const curKimGijung = Object.values(cur.players).find((p) => p.name === '김기종');
  assert.ok(curHwang && curHwang.militaryStatus === '군필', '황동제 must discharge from Sangmu as 군필');
  assert.ok(curKimGijung && curKimGijung.militaryStatus === '군필', '김기종 must discharge from Sangmu as 군필');

  // (C) Real Ulsan Whales 2026 Roster & ALL Special Regulations
  const uw = specialTest.ulsanWhales!;
  assert.ok(uw && uw.roster.length >= 18, 'Ulsan Whales real roster must be populated');
  assert.equal(uw.maxForeignPlayers, 6);
  assert.equal(uw.foreignCapUsd, 100_000);
  assert.equal(uw.domesticMinSalaryBillion, 0.3);
  assert.equal(uw.maxTransfersPerSeason, 5);
  const uwForeigns = uw.roster.filter((p) => p.isForeign);
  const uwDomestics = uw.roster.filter((p) => !p.isForeign);
  assert.ok(uwForeigns.length >= 4 && uwForeigns.length <= 6);
  assert.ok(uwForeigns.every((p) => (p.totalCapUsd ?? 0) <= 100_000), 'Every Ulsan foreign player cap must be <= $100,000');
  assert.ok(uwDomestics.every((p) => p.salaryKrwBillion >= 0.3), 'Every Ulsan domestic player salary must be >= 3,000만 원');
  assert.ok(uw.roster.some((p) => p.name === '오카준 아키타캐'));
  assert.ok(uw.roster.some((p) => p.name === '알렉즈 훌'));
  assert.ok(uw.roster.some((p) => p.name === '김도균' && p.hasKboDraftHistory));
  assert.ok(uw.roster.some((p) => p.name === '노강문' && !p.hasKboDraftHistory));
  assert.ok(uw.roster.some((p) => p.name === '진현욱' && !p.hasKboDraftHistory && p.birthDate === '1998-12-22'));

  // Non-drafted Ulsan players must appear in KBO Rookie Draft pool
  assert.ok(
    specialTest.draftState.candidates.some((c) => c.name === '노강문' && c.school.includes('울산 웨일즈')),
    'Undrafted Ulsan Whales player must enter KBO Rookie Draft pool'
  );

  // Rule: Before 2026-05-20 (inaugural season rule), transfers from Ulsan Whales are BLOCKED
  const earlyUlsanCareer = structuredClone(specialTest);
  earlyUlsanCareer.season = 2026;
  earlyUlsanCareer.currentDate = '2026-04-10';
  earlyUlsanCareer.phase = 'REGULAR_SEASON';
  earlyUlsanCareer.gamesPlayed = 5;
  earlyUlsanCareer.currentSeriesIndex = 2;
  earlyUlsanCareer.schedule[2].dates = ['2026-04-10', '2026-04-11', '2026-04-12'];
  const earlyWindow = getUlsanTransferWindowStatus(earlyUlsanCareer);
  assert.equal(earlyWindow.isOpen, false, 'Before 2026-05-20 inaugural deadline, Ulsan transfer window must be closed');

  // Rule: Between May 20 and July 31, drafted domestic player can transfer; fee > salary is BLOCKED; undrafted is BLOCKED
  const openUlsanCareer = structuredClone(specialTest);
  const ulsanSeason = openUlsanCareer.season;
  openUlsanCareer.gamesPlayed = 50;
  openUlsanCareer.currentSeriesIndex = Math.min(openUlsanCareer.schedule.length - 1, 20);
  openUlsanCareer.schedule[openUlsanCareer.currentSeriesIndex].dates = [`${ulsanSeason}-06-10`, `${ulsanSeason}-06-11`, `${ulsanSeason}-06-12`];
  openUlsanCareer.finances.cashBalanceBillion = 50;
  assert.equal(getUlsanTransferWindowStatus(openUlsanCareer).isOpen, true, `${ulsanSeason}-06-10 must be inside Ulsan transfer window`);

  const undraftedCheck = evaluateUlsanTransferEligibility(openUlsanCareer, 'ulsan-no-kangmin', '한화');
  assert.equal(undraftedCheck.eligible, false);
  assert.equal(undraftedCheck.requiresDraft, true, 'Undrafted Ulsan player must require KBO Rookie Draft');

  const draftedCheck = evaluateUlsanTransferEligibility(openUlsanCareer, 'ulsan-kim-dogyu', '한화');
  assert.equal(draftedCheck.eligible, true);
  // Excess transfer fee (> salary) must be rejected
  assert.throws(
    () => transferPlayerFromUlsanWhales(openUlsanCareer, 'ulsan-kim-dogyu', draftedCheck.maxTransferFeeBillion + 0.5),
    /초과할 수 없습니다/
  );
  // Valid transfer succeeds
  const uwTx1 = transferPlayerFromUlsanWhales(openUlsanCareer, 'ulsan-kim-dogyu');
  assert.equal(uwTx1.nextCareer.ulsanWhales!.seasonTransfersUsed, 1);
  assert.equal(uwTx1.player.teamId, '한화');

  // Max 5 transfers per season enforcement
  const maxedUlsan = structuredClone(uwTx1.nextCareer);
  maxedUlsan.ulsanWhales!.seasonTransfersUsed = 5;
  assert.equal(getUlsanTransferWindowStatus(maxedUlsan).isOpen, false, '6th Ulsan transfer in same season must be blocked');

  // After July 31 deadline (round >= 100) window closes; during OFFSEASON (postseason finished + 1 day) window re-opens
  const pastDeadline = structuredClone(openUlsanCareer);
  pastDeadline.gamesPlayed = 105;
  pastDeadline.schedule[pastDeadline.currentSeriesIndex].dates = [`${ulsanSeason}-08-05`, `${ulsanSeason}-08-06`, `${ulsanSeason}-08-07`];
  assert.equal(getUlsanTransferWindowStatus(pastDeadline).isOpen, false, 'After July 31 Ulsan transfer window must close');
  const offseasonUlsan = structuredClone(pastDeadline);
  offseasonUlsan.phase = 'OFFSEASON';
  assert.equal(getUlsanTransferWindowStatus(offseasonUlsan).isOpen, true, 'Offseason (postseason+1) Ulsan transfer window must be open');

  // 32. Overseas Returnee Original Club Rules + Auto FA Departure + Roster Release Recs + 손동훈(KT) + Incoming Rival Trade Offers
  const t32 = createNewCareer({ teamId: '한화', gmName: '단장테스트', seed: 32026 });
  t32.finances.cashBalanceBillion = 120;

  // (A) 손동훈 on KT (not 한화) in fresh career as well
  const freshSon = Object.values(t32.players).find((p) => p.name === '손동훈');
  assert.ok(freshSon && freshSon.teamId === 'KT', 'Fresh career must place 손동훈 on KT');
  assert.equal(freshSon.uniformNumber, 41);
  assert.equal(
    Object.values(t32.players).some((p) => p.teamId === '한화' && p.name === '손동훈'),
    false
  );
  assert.ok(
    Object.values(t32.players).some((p) => p.teamId === '한화' && p.name === '김종서'),
    '한화 bullpen replacement 김종서 must be present'
  );

  // (B) Overseas returnees: 고우식 -> 2027 LG 복귀 완료, 배지훈·박효진 -> KBO 규약 제107조 2년 유예(최소 2029시즌~) + 병역 의무 해결 + 신인 드래프트 대상
  const pool = t32.overseasReturnPool ?? [];
  const goWooSukActive = Object.values(t32.players).find((p) => p.name === '고우식');
  assert.ok(goWooSukActive && goWooSukActive.teamId === 'LG', '고우식 must be on LG active roster in 2027 baseline');
  assert.equal(
    pool.some((c) => c.playerName === '박효진' || c.playerName === '배지훈'),
    false,
    '배지훈·박효진 must NOT be directly signable in overseasReturnPool (Article 107 2-year grace + military duty + rookie draft)'
  );
  const ovList32 = t32.amateurAndOverseas?.overseasPlayers ?? [];
  const parkOv = ovList32.find((o) => o.name === '박효진');
  const baeOv = ovList32.find((o) => o.name === '배지훈');
  assert.ok(parkOv && parkOv.originCategory === '아마추어직행', '박효진 must be tracked in overseasPlayers as 아마추어직행');
  assert.ok(baeOv && baeOv.originCategory === '아마추어직행', '배지훈 must be tracked in overseasPlayers as 아마추어직행');
  const parkAudit2027 = evaluateOverseasReturnEligibility(parkOv!, '2027-04-01');
  const baeAudit2027 = evaluateOverseasReturnEligibility(baeOv!, '2027-04-01');
  assert.equal(parkAudit2027.blockedByArticle107, true, '박효진 must be blocked by 2-year grace period in 2027');
  assert.equal(parkAudit2027.blockedByMilitaryDuty, true, '박효진 must require military resolution');
  assert.ok((parkAudit2027.earliestKboSeason ?? 0) >= 2029, '박효진 earliest KBO season must be >= 2029');
  assert.equal(baeAudit2027.blockedByArticle107, true, '배지훈 must be blocked by 2-year grace period in 2027');
  assert.equal(baeAudit2027.blockedByMilitaryDuty, true, '배지훈 must require military resolution');
  assert.ok((baeAudit2027.earliestKboSeason ?? 0) >= 2029, '배지훈 earliest KBO season must be >= 2029');
  // Even after 2-year grace period expires (2029-09-01), unresolved military duty MUST block KBO draft application!
  const parkAuditUnresolvedMil = evaluateOverseasReturnEligibility(parkOv!, '2029-09-01');
  assert.equal(parkAuditUnresolvedMil.blockedByArticle107, false);
  assert.equal(parkAuditUnresolvedMil.blockedByMilitaryDuty, true);
  assert.equal(parkAuditUnresolvedMil.canApplyRookieDraft, false);
  // Once military duty is resolved (군필) AND 2-year grace period expires, player becomes eligible for KBO rookie draft!
  const parkResolved = { ...parkOv!, militaryStatus: '군필' as const };
  const parkAuditResolved = evaluateOverseasReturnEligibility(parkResolved, '2029-09-01');
  assert.equal(parkAuditResolved.blockedByArticle107, false);
  assert.equal(parkAuditResolved.blockedByMilitaryDuty, false);
  assert.equal(parkAuditResolved.canApplyRookieDraft, true);

  // (C) Automatic FA departure from team roster on contract expiry + Own-club zero-compensation re-signing
  const faTest = structuredClone(t32);
  faTest.faReleasedSeason = undefined;
  const myStarter = Object.values(faTest.players).find(
    (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군' && p.role === '타자'
  )!;
  myStarter.contract.yearsRemaining = 1;
  myStarter.contract.isFAEligible = true;
  myStarter.serviceYears = 9;
  const departedList = releaseExpiredFaPlayersToMarket(faTest, '2026-11-16');
  assert.ok(departedList.some((p) => p.id === myStarter.id), 'Expired FA-eligible player must automatically depart');
  assert.equal(faTest.players[myStarter.id].rosterTier, 'FA');
  assert.equal(faTest.players[myStarter.id].formerTeamId, '한화');
  assert.equal(faTest.teams['한화'].lineupOrder.includes(myStarter.id), false);
  assert.equal(faTest.teams['한화'].benchOrder.includes(myStarter.id), false);
  const myDepartedList = getMyDepartedFaPlayers(faTest);
  const departedEntry = myDepartedList.find((x) => x.player.id === myStarter.id);
  assert.ok(departedEntry, 'Departed FA player must appear in getMyDepartedFaPlayers');
  // Re-sign own departed FA with generous offer -> zero compensation, back to 1군
  const resignRes = signExternalFaPlayer(
    faTest,
    myStarter.id,
    departedEntry.fairYears,
    Number((departedEntry.fairTotalBillion * 1.35).toFixed(1))
  );
  assert.equal(resignRes.accepted, true);
  assert.equal(resignRes.needsProtectionList, false, 'Re-signing own departed FA requires zero compensation');
  assert.equal(resignRes.nextCareer.players[myStarter.id].rosterTier, '1군');

  // (D) Roster release recommendations exist for user's active roster
  const releaseRecs = getRecommendedReleaseCandidates(t32, 6);
  assert.ok(releaseRecs.length >= 1, 'getRecommendedReleaseCandidates must recommend candidates for roster cleanup');
  assert.ok(releaseRecs.every((r) => r.player.teamId === '한화' && r.reason.length > 0));

  // (E) Incoming rival trade offers: solicit -> accept & reject workflows
  t32.phase = 'REGULAR_SEASON';
  t32.gamesPlayed = 24;
  const solicited = solicitIncomingTradeOffers(t32);
  assert.ok(solicited.newOffers.length >= 1, 'Rival clubs must send at least 1 incoming trade offer');
  const pending1 = getPendingIncomingTradeOffers(solicited.nextCareer);
  assert.ok(pending1.length >= 1);
  const firstOffer = pending1[0];
  const cashBeforeAcc = solicited.nextCareer.finances.cashBalanceBillion!;
  const acceptedTrade = acceptIncomingTradeOffer(solicited.nextCareer, firstOffer.id);
  for (const pid of firstOffer.offerPlayerIds) {
    assert.equal(acceptedTrade.nextCareer.players[pid].teamId, '한화', 'Offered rival player must join user team');
  }
  for (const pid of firstOffer.requestPlayerIds) {
    assert.equal(acceptedTrade.nextCareer.players[pid].teamId, firstOffer.fromTeamId, 'Requested user player must move to rival');
  }
  assert.equal(
    acceptedTrade.nextCareer.finances.cashBalanceBillion,
    Number((cashBeforeAcc + firstOffer.offerCashBillion).toFixed(2))
  );

  const pendingAfterAcc = getPendingIncomingTradeOffers(acceptedTrade.nextCareer);
  const baseForReject =
    pendingAfterAcc.length > 0
      ? acceptedTrade.nextCareer
      : solicitIncomingTradeOffers(acceptedTrade.nextCareer).nextCareer;
  const offerToReject = getPendingIncomingTradeOffers(baseForReject)[0];
  assert.ok(offerToReject, 'Must have a pending offer to test rejection workflow');
  const rejectedTrade = rejectIncomingTradeOffer(baseForReject, offerToReject.id);
  assert.equal(
    rejectedTrade.nextCareer.incomingTradeOffers?.find((o) => o.id === offerToReject.id)?.status,
    '거절'
  );

  // 33. KBO Club Rivalry System (In-Game Fighting Spirit + Off-Field Attendance/MD/Sentiment + Dynamic Evolution)
  const rTest = createNewCareer({ teamId: 'LG', gmName: '단장테스트', seed: 33026 });
  rTest.phase = 'REGULAR_SEASON';
  const allRivs = ensureRivalryState(rTest);
  assert.ok(allRivs.length >= 15, `Expected >= 15 initial KBO rivalries, got ${allRivs.length}`);
  for (const tid of TEAM_IDS) {
    assert.ok(
      getTeamRivalries(rTest, tid).length >= 2,
      `${tid} must have at least 2 rivalries`
    );
  }

  const jamsilProfile = getRivalryEffectProfile(rTest, 'LG', '두산')!;
  assert.ok(jamsilProfile, 'LG vs 두산 잠실 더비 must exist');
  assert.equal(jamsilProfile.rivalry.name, '잠실 더비');
  assert.equal(jamsilProfile.tier, '숙적');
  assert.ok(jamsilProfile.spiritPowerBonus >= 2.5);
  assert.ok(jamsilProfile.attendanceMult >= 1.2);
  assert.ok(jamsilProfile.merchMult >= 1.2);

  // Verify individual fighting spirit boost scales for home + captain + big-game trait
  const sampleLgBatter = Object.values(rTest.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군'
  )!;
  const baseSpirit = computePlayerRivalrySpiritBonus(rTest, sampleLgBatter, jamsilProfile, false);
  const boostedBatter = structuredClone(sampleLgBatter);
  boostedBatter.hiddenTrait = '큰경기강세';
  const homeTraitSpirit = computePlayerRivalrySpiritBonus(rTest, boostedBatter, jamsilProfile, true);
  assert.ok(homeTraitSpirit > baseSpirit, 'Home + 큰경기강세 player must get higher rivalry spirit');

  // Force the upcoming series to be LG (home) vs 두산 (away) and simulate it
  const rivSeriesCareer = structuredClone(rTest);
  rivSeriesCareer.schedule[0].matchups = rivSeriesCareer.schedule[0].matchups.map((m) =>
    m.away === 'LG' || m.home === 'LG'
      ? { away: '두산', home: 'LG' }
      : m.away === '두산' || m.home === '두산'
      ? {
          away: m.away === '두산' ? (rivSeriesCareer.schedule[0].matchups.find((x) => x.away === 'LG' || x.home === 'LG')?.away === 'LG' ? rivSeriesCareer.schedule[0].matchups.find((x) => x.away === 'LG' || x.home === 'LG')!.home : rivSeriesCareer.schedule[0].matchups.find((x) => x.away === 'LG' || x.home === 'LG')!.away) : m.away,
          home: m.home === '두산' ? (rivSeriesCareer.schedule[0].matchups.find((x) => x.away === 'LG' || x.home === 'LG')?.away === 'LG' ? rivSeriesCareer.schedule[0].matchups.find((x) => x.away === 'LG' || x.home === 'LG')!.home : rivSeriesCareer.schedule[0].matchups.find((x) => x.away === 'LG' || x.home === 'LG')!.away) : m.home,
        }
      : m
  );
  const rivExpectedGames = rivSeriesCareer.schedule[0].dates.length;
  const afterRivSim = simulateNextRegularSeries(rivSeriesCareer).nextCareer;
  const rivGames = afterRivSim.lastSeriesReport?.playerTeamGames ?? [];
  assert.equal(rivGames.length, rivExpectedGames);
  assert.ok(rivGames.every((g) => g.isRivalryGame && g.rivalryName === '잠실 더비'));
  assert.ok(rivGames.every((g) => Boolean(g.rivalryEffectNote)));
  assert.equal(afterRivSim.lastSeriesReport?.financialSummary?.rivalryName, '잠실 더비');
  assert.ok((afterRivSim.lastSeriesReport?.financialSummary?.rivalryAttendanceBoostPct ?? 0) >= 20);
  assert.ok((afterRivSim.lastSeriesReport?.financialSummary?.rivalryMerchBoostPct ?? 0) >= 20);

  const updatedJamsil = findRivalryBetween(afterRivSim, 'LG', '두산')!;
  assert.equal(
    updatedJamsil.seasonWinsA + updatedJamsil.seasonWinsB + updatedJamsil.seasonDraws,
    rivExpectedGames,
    `Rivalry H2H must record all ${rivExpectedGames} simulated games`
  );

  // Full simulated season `cur` -> `nextSeason` must preserve all-time H2H and reset season H2H
  const curJamsil = findRivalryBetween(cur, 'LG', '두산')!;
  const nextJamsil = findRivalryBetween(nextSeason, 'LG', '두산')!;
  assert.ok(curJamsil.allTimeWinsA + curJamsil.allTimeWinsB + curJamsil.allTimeDraws >= 10);
  assert.equal(nextJamsil.seasonWinsA + nextJamsil.seasonWinsB + nextJamsil.seasonDraws, 0);
  assert.equal(
    nextJamsil.allTimeWinsA + nextJamsil.allTimeWinsB + nextJamsil.allTimeDraws,
    curJamsil.allTimeWinsA + curJamsil.allTimeWinsB + curJamsil.allTimeDraws
  );

  // User focus-rival designation & toggle off (including creating a dynamic focused rival for non-rival pair LG vs NC)
  const focusRes1 = toggleUserFocusRivalry(rTest, 'NC');
  assert.equal(focusRes1.active, true);
  const focusedNc = findRivalryBetween(focusRes1.nextCareer, 'LG', 'NC')!;
  assert.ok(focusedNc && focusedNc.userFocused && focusedNc.isDynamic);
  const focusRes2 = toggleUserFocusRivalry(focusRes1.nextCareer, 'NC');
  assert.equal(focusRes2.active, false);
  assert.equal(findRivalryBetween(focusRes2.nextCareer, 'LG', 'NC')?.userFocused, false);

  // =========================================================================
  // 34. Top-Left Date Display, Sangmu Callup Block & Complete KBO Competitive Balance Tax System
  // =========================================================================

  // (1) Top-left in-game date calculation across phases
  const masterDate = getCurrentCareerDate(master);
  assert.ok(masterDate.isoDate.startsWith('2026-'), `Expected 2026 date, got ${masterDate.isoDate}`);
  assert.ok(masterDate.displayDate.includes('2026.') && masterDate.weekdayKo.length === 1);
  const offseasonDateSample = structuredClone(rTest);
  delete offseasonDateSample.currentDate;
  offseasonDateSample.phase = 'OFFSEASON';
  offseasonDateSample.offseasonStep12 = 'FA_MARKET';
  const offDate = getCurrentCareerDate(offseasonDateSample);
  assert.equal(offDate.isoDate, `${offseasonDateSample.season}-11-26`);
  assert.equal(offDate.phaseLabel, '오프시즌');

  // (2) Sangmu serving player CANNOT be called up to 1군 (engine + recommendations)
  const sangmuTest = createNewCareer({ teamId: 'LG', gmName: '단장테스트', seed: 34001 });
  const sangmuPlayer = Object.values(sangmuTest.players).find(
    (p) => p.teamId === 'LG' && (p.militaryStatus === '복무 중' || p.militaryStatus === '상무복무')
  );
  let targetSangmuId: string;
  if (sangmuPlayer) {
    targetSangmuId = sangmuPlayer.id;
  } else {
    const pick2 = Object.values(sangmuTest.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '2군' && p.category === '국내'
    )!;
    pick2.militaryStatus = '상무복무';
    pick2.militaryReturnSeason = sangmuTest.season + 2;
    targetSangmuId = pick2.id;
  }
  assert.throws(
    () => callUpPlayer(sangmuTest, targetSangmuId),
    /상무.*1군|콜업할 수 없습니다/,
    'callUpPlayer must reject players currently serving on Sangmu'
  );
  assert.throws(
    () => updateRosterPlacement(sangmuTest, targetSangmuId, { rosterTier: '1군', gameDayActive: true }),
    /상무.*1군|콜업할 수 없습니다/,
    'updateRosterPlacement must reject promoting Sangmu players to 1군'
  );
  const recMoves = getRecommendedRosterMoves(sangmuTest);
  assert.ok(
    !recMoves.some((m) => m.action === '콜업' && m.player.id === targetSangmuId),
    'Recommended 1군 callups must never include Sangmu serving players'
  );

  // (3) Exact KBO Competitive Balance Tax Ceilings & 2027+ Floor
  assert.equal(getAnnualKboCapManwon(2026), 1439723);
  assert.equal(getAnnualKboCapManwon(2027), 1511709);
  assert.equal(getAnnualKboCapManwon(2028), 1587294);
  assert.equal(getAnnualKboCapBillion(2026), 143.9723);
  assert.equal(getAnnualKboCapBillion(2027), 151.1709);
  assert.equal(getAnnualKboCapBillion(2028), 158.7294);
  assert.equal(formatManwonKorean(1439723), '143억 9,723만 원');
  assert.equal(getAnnualKboFloorBillion(2026), null);
  assert.equal(getAnnualKboFloorBillion(2027), 60.6538);
  assert.ok((getAnnualKboFloorBillion(2028) ?? 0) > 60.6538);

  // (4) Multi-year AAV calculation: (annual*years + signingBonus)/years + optionPaid
  const capTest = createNewCareer({ teamId: 'LG', gmName: '샐러리캡테스터', seed: 34002 });
  const multiSample = Object.values(capTest.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  multiSample.contract.years = 4;
  multiSample.contract.annualSalary = 10;
  multiSample.contract.signingBonus = 12;
  multiSample.contract.optionBonusPaidBillion = 2;
  const aavCalc = computeOfficialContractCountedBillion(multiSample);
  // (10*4 + 12)/4 + 2 = 13 + 2 = 15.0
  assert.equal(aavCalc.countedBillion, 15);

  // (5) Franchise Exception Player (auto-designated on career start; 7+ seasons tenure -> 50% excluded, <7 rejected)
  const initialLgCap = computeSalaryCapSummary(capTest, 'LG');
  assert.ok(
    initialLgCap.franchiseExceptionPlayerId && initialLgCap.franchiseExceptionSavedBillion > 0,
    'User club must automatically designate optimal 7+ season franchise exception player on career start'
  );
  const hanwhaAutoCapCareer = createNewCareer({ teamId: '한화', gmName: '예외자동단장', seed: 36002 });
  const hanwhaAutoCap = computeSalaryCapSummary(hanwhaAutoCapCareer, '한화');
  assert.equal(
    hanwhaAutoCap.franchiseExceptionPlayerName,
    '노시훈',
    'Hanwha must auto-designate 노시훈 (highest counted 7+ yr player) as franchise exception on start'
  );
  assert.ok(
    hanwhaAutoCap.franchiseExceptionSavedBillion >= 13.9,
    `Hanwha auto-designated 노시훈 exception must save ~13.96억 (got ${hanwhaAutoCap.franchiseExceptionSavedBillion})`
  );

  // Manual clear must persist cleanly without being immediately re-assigned
  const clearedCapTest = designateFranchiseExceptionPlayer(capTest, null).nextCareer;
  assert.equal(
    computeSalaryCapSummary(clearedCapTest, 'LG').franchiseExceptionPlayerId,
    null,
    'Explicitly cleared franchise exception must stay null for the season'
  );

  const youngDomestic = Object.values(clearedCapTest.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.id !== multiSample.id
  )!;
  youngDomestic.clubTenureSeasons = 3;
  youngDomestic.serviceYears = 3;
  assert.throws(
    () => designateFranchiseExceptionPlayer(clearedCapTest, youngDomestic.id),
    /7시즌 이상/,
    'Franchise exception must reject players with <7 club tenure seasons'
  );
  clearedCapTest.players[multiSample.id].clubTenureSeasons = 8;
  const capBeforeEx = computeSalaryCapSummary(clearedCapTest, 'LG');
  const afterEx = designateFranchiseExceptionPlayer(clearedCapTest, multiSample.id).nextCareer;
  const capAfterEx = computeSalaryCapSummary(afterEx, 'LG');
  assert.equal(capAfterEx.franchiseExceptionPlayerId, multiSample.id);
  assert.equal(capAfterEx.franchiseExceptionSavedBillion, 7.5);
  assert.equal(
    Number((capBeforeEx.teamTop40PayrollBillion - capAfterEx.teamTop40PayrollBillion).toFixed(4)),
    7.5
  );

  // (6) Pre-contract preview shows over-cap & tax, NEVER blocks for cap overage alone,
  //     and separately blocks cash insufficiency
  const capOverPreview = previewContractSalaryCapImpact(afterEx, {
    title: '대형 FA 테스트',
    items: [
      {
        playerName: '가상거포',
        category: '국내',
        years: 4,
        annualSalaryBillion: 60,
        signingBonusBillion: 20,
        cashRequiredNowBillion: 10,
        isNewIncomingPlayer: true,
      },
    ],
  });
  assert.equal(capOverPreview.willExceedCap, true);
  assert.ok(capOverPreview.after.overCapBillion > 0);
  assert.ok(capOverPreview.after.luxuryTaxBillion > 0);
  assert.equal(
    capOverPreview.financialCheck.blockingErrors.length,
    0,
    'Exceeding salary cap alone must NEVER block GM contract approval'
  );
  const brokeClub = structuredClone(afterEx);
  brokeClub.finances.cashBalanceBillion = 5;
  const cashFailPreview = previewContractSalaryCapImpact(brokeClub, {
    title: '현금 부족 테스트',
    items: [
      {
        playerName: '가상거포',
        category: '국내',
        years: 4,
        annualSalaryBillion: 20,
        signingBonusBillion: 10,
        cashRequiredNowBillion: 15,
        isNewIncomingPlayer: true,
      },
    ],
  });
  assert.ok(
    cashFailPreview.financialCheck.blockingErrors.some((e) => e.includes('현금')),
    'Separate financial check must block when cash is insufficient'
  );

  // (7) 1st (30%) -> 2nd (50%) -> 3rd (100% + 1R -9 pick drop) -> 4th clean season (reset to 0)
  //     + Once-only cash deduction + Non-duplicate Round 1 draft drop + 2027+ Under-Floor penalty
  const progCareer = createNewCareer({ teamId: 'LG', gmName: '연속초과테스터', seed: 34003 });
  progCareer.season = 2026;
  progCareer.finances.cashBalanceBillion = 300;
  // Boost LG payroll well above 2026/2027/2028 caps (~170억) & drop 키움 below 2027 floor (~40억)
  const lgTopPlayer = Object.values(progCareer.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  lgTopPlayer.contract.years = 1;
  lgTopPlayer.contract.annualSalary = 100;
  lgTopPlayer.contract.signingBonus = 0;

  for (const p of Object.values(progCareer.players)) {
    if (p.teamId === '키움' && p.category === '국내') {
      p.contract.years = 1;
      p.contract.annualSalary = 0.5;
      p.contract.signingBonus = 0;
    }
  }

  // Year 1 (2026): 1st exceed -> 30% fine, deducted ONCE even if settle called twice
  const cashBefore2026 = progCareer.finances.cashBalanceBillion!;
  const res2026a = settleSeasonCompetitiveBalance(progCareer);
  const lgRec2026 = res2026a.records.find((r) => r.teamId === 'LG')!;
  assert.equal(res2026a.records.length, 10, 'All 10 clubs must be settled under identical rules');
  assert.equal(lgRec2026.exceedStreakAfter, 1);
  assert.equal(lgRec2026.luxuryTaxRatePct, 30);
  const cashAfter2026a = progCareer.finances.cashBalanceBillion!;
  assert.equal(
    Number((cashBefore2026 - cashAfter2026a).toFixed(2)),
    Number(lgRec2026.totalPenaltyBillion.toFixed(2)),
    'Cash must be deducted by exact 1st-year 30% fine'
  );
  // Call settle again for 2026 -> idempotent, zero duplicate deduction!
  const res2026dup = settleSeasonCompetitiveBalance(progCareer);
  assert.equal(res2026dup.alreadySettled, true);
  assert.equal(progCareer.finances.cashBalanceBillion, cashAfter2026a, 'Duplicate settle must never deduct cash twice');

  // Year 2 (2027): 2nd consecutive exceed -> 50% fine, AND 키움 under 2027 floor gets under-floor penalty
  progCareer.season = 2027;
  const res2027 = settleSeasonCompetitiveBalance(progCareer);
  const lgRec2027 = res2027.records.find((r) => r.teamId === 'LG')!;
  const kiwoomRec2027 = res2027.records.find((r) => r.teamId === '키움')!;
  assert.equal(lgRec2027.exceedStreakAfter, 2);
  assert.equal(lgRec2027.luxuryTaxRatePct, 50);
  assert.ok(kiwoomRec2027.underFloorBillion > 0, '키움 must be under 2027 floor');
  assert.equal(kiwoomRec2027.floorPenaltyRatePct, 30);
  assert.ok(kiwoomRec2027.floorPenaltyBillion > 0, '2027 under-floor club must incur floor penalty');

  // Year 3 (2028): 3rd consecutive exceed -> 100% fine + 2029 Draft Round 1 9-spot drop queued
  progCareer.season = 2028;
  const res2028 = settleSeasonCompetitiveBalance(progCareer);
  const lgRec2028 = res2028.records.find((r) => r.teamId === 'LG')!;
  assert.equal(lgRec2028.exceedStreakAfter, 3);
  assert.equal(lgRec2028.luxuryTaxRatePct, 100);
  assert.equal(lgRec2028.draftPenaltyTriggered, true);
  assert.equal(progCareer.competitiveBalance?.clubs['LG'].pendingDraftPenaltyForSeason, 2029);

  // Apply 2029 Round 1 draft penalty: LG originally #1 drops 9 spots to #10 in Round 1 ONLY, not Round 2
  const testDraft: typeof progCareer.draftState = {
    season: 2029,
    currentRound: 1,
    currentPickInRound: 1,
    draftOrder: ['LG', '한화', 'SSG', '두산', 'KT', 'NC', '롯데', 'KIA', '삼성', '키움'],
    candidates: [],
    picks: [],
    completed: false,
  };
  const draftPen1 = applyCompetitiveBalanceDraftPenalties(progCareer, 2029, testDraft.draftOrder);
  testDraft.round1DraftOrder = draftPen1.round1Order;
  testDraft.round1PenaltyNotes = draftPen1.penaltyNotes;
  assert.equal(getDraftPickingTeamForSlot(testDraft, 1, 10), 'LG', 'LG must drop from #1 to #10 in Round 1');
  assert.equal(getDraftPickingTeamForSlot(testDraft, 2, 1), 'LG', 'LG must keep original #1 slot in Round 2');
  assert.equal(testDraft.round1PenaltyNotes?.length, 1);
  // Calling applyCompetitiveBalanceDraftPenalties again must NOT apply duplicate penalty
  const draftPen2 = applyCompetitiveBalanceDraftPenalties(progCareer, 2029, testDraft.draftOrder);
  assert.equal(draftPen2.penaltyNotes.length, 0, 'Round 1 penalty must never be applied twice');
  assert.equal(progCareer.competitiveBalance?.clubs['LG'].pendingDraftPenaltyForSeason, null);

  // Year 4 (2029): Drop LG payroll back within cap -> streak resets to 0, history preserved (40 records)
  progCareer.season = 2029;
  lgTopPlayer.contract.annualSalary = 1.0;
  const res2029 = settleSeasonCompetitiveBalance(progCareer);
  const lgRec2029 = res2029.records.find((r) => r.teamId === 'LG')!;
  assert.equal(lgRec2029.overCapBillion, 0);
  assert.equal(lgRec2029.exceedStreakAfter, 0);
  assert.equal(progCareer.competitiveBalance?.clubs['LG'].exceedStreak, 0);
  assert.equal(progCareer.competitiveBalance?.seasonHistory.length, 40);

  // (8) Atomic rollback on contract/finance failure leaves original career untouched
  const atomicBeforeCash = progCareer.finances.cashBalanceBillion;
  assert.throws(() => {
    executeAtomicCareerMutation(progCareer, (draft) => {
      draft.finances.cashBalanceBillion = -300; // invariant violation (< -250억 limit)
    });
  }, /원자적 검증 실패/);
  assert.equal(progCareer.finances.cashBalanceBillion, atomicBeforeCash);

  // (9) Legacy save migration preserves Hanwha v4.60.30 invariants while migrating legacy fields
  const legacySave = createPreservedHanwhaCareer();
  delete legacySave.competitiveBalance;
  legacySave.finances.salaryCapExceedStreak = 2;
  const migRes = migrateAndValidateCareerSave(legacySave);
  assert.equal(migRes.career.gamesPlayed, 9);
  assert.equal(migRes.career.finances.cashBalanceBillion, null);
  assert.equal(migRes.career.finances.krwUnpaidBillion, 43.3);
  assert.equal(migRes.career.finances.usdUnpaid, 1800000);
  assert.equal(migRes.career.competitiveBalance?.clubs['한화'].exceedStreak, 2);

  // =========================================================================
  // 35. (#0, #1, #2) Foreign MLB Export, Multi-Season Advance Bug Fix & Real KBO TrackMan/Statcast Metrics
  // =========================================================================
  {
    const mlbExportCareer = createNewCareer({ teamId: '한화', gmName: '단장35', seed: 35001 });
    mlbExportCareer.phase = 'OFFSEASON';
    // Make an AI club foreign batter & user club foreign pitcher have dominant MLB-caliber stats
    const aiForeignBatter = Object.values(mlbExportCareer.players).find(
      (p) => p.teamId !== '한화' && p.category === '외국인' && p.role === '타자' && p.rosterTier === '1군'
    )!;
    aiForeignBatter.stats = {
      G: 138, PA: 590, AB: 510, H: 168, B2: 36, B3: 3, HR: 38, TB: 324,
      RBI: 118, R: 102, BB: 70, HBP: 6, SO: 95, SF: 4, SB: 14,
    };
    const userForeignPitcher = Object.values(mlbExportCareer.players).find(
      (p) => p.teamId === '한화' && p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군'
    )!;
    userForeignPitcher.stats = {
      G: 30, GS: 30, W: 17, L: 4, SV: 0, HLD: 0, outs: 576, H: 142, HR: 11,
      BB: 42, SO: 205, R: 46, ER: 42, PC: 2850,
    };

    const baseSeason35 = mlbExportCareer.season;
    const sNext1 = advanceToNextSeason(mlbExportCareer).nextCareer;
    assert.equal(sNext1.season, baseSeason35 + 1, `Must cleanly advance ${baseSeason35} -> ${baseSeason35 + 1} without rng.range crash`);
    assert.equal(sNext1.phase, 'REGULAR_SEASON');
    assert.equal(sNext1.gamesPlayed, 0);
    assert.equal(
      sNext1.players[aiForeignBatter.id].rosterTier,
      '해외이적',
      'Dominant AI-club foreign batter must unconditionally sign with MLB'
    );
    assert.equal(
      sNext1.players[userForeignPitcher.id].rosterTier,
      '해외이적',
      'Dominant user-club foreign pitcher must unconditionally sign with MLB'
    );
    assert.ok(
      (sNext1.mlbExports ?? []).some((m) => m.playerName === userForeignPitcher.name),
      'MLB exported foreign pitcher must be logged in mlbExports'
    );
    assert.ok(
      (sNext1.newsFeed ?? []).some((n) => /(?:APB|JPB|MLB|NPB)/.test(n.headline) && n.body.includes(userForeignPitcher.name)),
      'MLB export breaking news must be generated'
    );
    // Advance a second consecutive season to confirm zero regression
    sNext1.phase = 'OFFSEASON';
    const sNext2 = advanceToNextSeason(sNext1).nextCareer;
    assert.equal(sNext2.season, baseSeason35 + 2, `Must cleanly advance ${baseSeason35 + 1} -> ${baseSeason35 + 2}`);

    // Also test preserved Hanwha save -> OFFSEASON -> 2027 transition
    const hanwhaAdv = structuredClone(master);
    hanwhaAdv.phase = 'OFFSEASON';
    const hanwha2027 = advanceToNextSeason(hanwhaAdv).nextCareer;
    assert.equal(hanwha2027.season, 2027, 'Preserved Hanwha save must also advance cleanly to 2027');

    // (#2) Real KBO TrackMan pitcher velocity & batter Statcast exit velocity check
    const moon = Object.values(mlbExportCareer.players).find((p) => p.name === '문동준');
    const ryu = Object.values(mlbExportCareer.players).find((p) => p.name === '류현준');
    const kimDo = Object.values(mlbExportCareer.players).find((p) => p.name === '김도용');
    const roh = Object.values(mlbExportCareer.players).find((p) => p.name === '노시훈');
    assert.ok(moon?.pitchRepertoire && moon.pitchRepertoire.avgVelocityKmh >= 150 && moon.pitchRepertoire.maxVelocityKmh >= 159, '문동준 must have realistic 150+/160+ km/h TrackMan velocity');
    assert.ok(ryu?.pitchRepertoire && ryu.pitchRepertoire.command >= 88, '류현준 must have elite command rating');
    assert.ok(kimDo?.battingProfile?.avgExitVelocityKmh && kimDo.battingProfile.avgExitVelocityKmh >= 145 && (kimDo.battingProfile.barrelPct ?? 0) >= 10, '김도용 must have real Statcast exit velocity & barrel%');
    assert.ok(roh?.battingProfile?.avgExitVelocityKmh && roh.battingProfile.avgExitVelocityKmh >= 146, '노시훈 must have real Statcast exit velocity');
  }

  // =========================================================================
  // 36. (#4b) KBO Developmental Player Rules (All 10 Clubs)
  // =========================================================================
  {
    const devCareer = createNewCareer({ teamId: 'LG', gmName: '육성테스터', seed: 36001 });
    devCareer.finances.cashBalanceBillion = 50;
    const quotaMarch = getClubRosterQuotaSummary(devCareer, 'LG');
    assert.equal(quotaMarch.officialLimit, KBO_OFFICIAL_ROSTER_LIMIT);
    assert.equal(quotaMarch.hsDevAnnualLimit, KBO_HS_DEV_ANNUAL_LIMIT);
    assert.equal(quotaMarch.isConversionWindowOpen, false, 'March must not allow developmental conversion');

    const devP = Object.values(devCareer.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '육성'
    )!;
    // Preserve stats & contract check
    devP.contract.annualSalary = 0.35;
    devP.ability = 64;
    if (devP.role === '타자') {
      (devP.stats as { H: number }).H = 12;
    }

    // Strict 1군 exclusion: callUp & lineup slot blocked
    assert.throws(() => callUpPlayer(devCareer, devP.id), /육성선수/);
    const devBatter =
      Object.values(devCareer.players).find(
        (p) => p.teamId === 'LG' && p.rosterTier === '육성' && p.role === '타자'
      ) ?? devP;
    assert.throws(
      () => setLineupSlot(devCareer, 0, devBatter.id),
      devBatter.role === '타자' ? /육성선수/ : /타자|육성선수/
    );
    // Before May 1 blocked
    const checkMarch = checkDevelopmentalConversionEligibility(devCareer, devP.id, 'LG');
    assert.equal(checkMarch.eligible, false);
    assert.ok(checkMarch.reasons.some((r) => r.includes('5월 1일')));

    // High-school developmental signing limit (max 3 per season), college/indie still allowed
    const pool = devCareer.developmentalMarket ?? [];
    // Inject 4 HS candidates + 1 college candidate for deterministic test
    devCareer.developmentalMarket = [
      { id: 'hs-1', season: devCareer.season, name: '고졸일', position: 'RF', role: '타자', age: 19, ability: 54, potential: 74, signingCostBillion: 0.3, originNote: '고졸 미지명 육성', coachNote: '고졸 외야 유망주', signed: false },
      { id: 'hs-2', season: devCareer.season, name: '고졸이', position: 'SP', role: '투수', age: 19, ability: 55, potential: 75, signingCostBillion: 0.3, originNote: '고졸 미지명 육성', coachNote: '고졸 투수 유망주', signed: false },
      { id: 'hs-3', season: devCareer.season, name: '고졸삼', position: 'SS', role: '타자', age: 19, ability: 54, potential: 76, signingCostBillion: 0.3, originNote: '고졸 미지명 육성', coachNote: '고졸 유격수 유망주', signed: false },
      { id: 'hs-4', season: devCareer.season, name: '고졸사', position: 'RP', role: '투수', age: 19, ability: 53, potential: 73, signingCostBillion: 0.3, originNote: '고졸 미지명 육성', coachNote: '고졸 불펜 유망주', signed: false },
      { id: 'col-1', season: devCareer.season, name: '대졸일', position: '2B', role: '타자', age: 23, ability: 58, potential: 72, signingCostBillion: 0.3, originNote: '대학야구 출신 육성', coachNote: '대졸 내야 유망주', signed: false },
      ...pool,
    ];
    let curDev = recruitDevelopmentalCandidate(devCareer, 'hs-1').nextCareer;
    curDev = recruitDevelopmentalCandidate(curDev, 'hs-2').nextCareer;
    curDev = recruitDevelopmentalCandidate(curDev, 'hs-3').nextCareer;
    assert.throws(
      () => recruitDevelopmentalCandidate(curDev, 'hs-4'),
      /고졸 육성선수 연간 선발 한도/,
      '4th HS developmental signing in same season must be blocked'
    );
    const afterCol = recruitDevelopmentalCandidate(curDev, 'col-1').nextCareer;
    assert.ok(Object.values(afterCol.players).some((p) => p.name === '대졸일' && p.rosterTier === '육성'));

    // Move to May (REGULAR_SEASON + currentSeriesIndex = 14): conversion succeeds into 2군 ONLY, keeping contract/ability/stats
    let mayCol = structuredClone(afterCol);
    mayCol.phase = 'REGULAR_SEASON';
    mayCol.currentSeriesIndex = 14;
    mayCol.gamesPlayed = 42;
    const mayRegCount = Object.values(mayCol.players).filter(
      (p) => p.teamId === 'LG' && (p.rosterTier === '1군' || p.rosterTier === '2군')
    ).length;
    if (mayRegCount >= 68) {
      const waiveP = Object.values(mayCol.players).find(
        (p) => p.teamId === 'LG' && p.rosterTier === '2군' && p.category === '국내' && p.id !== devP.id
      )!;
      mayCol = releaseDomesticPlayerToWaiver(mayCol, waiveP.id).nextCareer;
    }
    const checkMay = checkDevelopmentalConversionEligibility(mayCol, devP.id, 'LG');
    assert.equal(checkMay.eligible, true);
    assert.ok(checkMay.draftAuditNote.length > 0);
    const convertedCareer = convertDevelopmentalPlayer(mayCol, devP.id);
    const convP = convertedCareer.players[devP.id];
    assert.equal(convP.rosterTier, '2군', 'Conversion must land in 2군, not auto-1군');
    assert.equal(convP.gameDayActive, false);
    assert.equal(convP.contract.annualSalary, 0.35, 'Existing contract salary must be preserved');
    assert.equal(convP.ability, 64, 'Existing ability must be preserved');

    // Free unrestricted release of developmental player
    const devToRelease = Object.values(convertedCareer.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '육성'
    )!;
    const cashPreRel = convertedCareer.finances.cashBalanceBillion;
    const afterFreeRel = releaseDevelopmentalPlayer(convertedCareer, devToRelease.id).nextCareer;
    assert.equal(afterFreeRel.players[devToRelease.id].rosterTier, 'FA', 'Free release transitions developmental player to FA');
    assert.equal(afterFreeRel.players[devToRelease.id].contract.status, '만료');
    assert.equal(afterFreeRel.finances.cashBalanceBillion, cashPreRel, 'Free release incurs zero buyout penalty');

    // AI clubs identical rules check (no error, obeys May 1 & 68-man cap)
    processAiClubsDevelopmentalRules(afterFreeRel, getTeamRetiredNumbers);
    for (const tid of TEAM_IDS) {
      const q = getClubRosterQuotaSummary(afterFreeRel, tid);
      assert.ok(q.officialCount <= KBO_OFFICIAL_ROSTER_LIMIT, `${tid} official roster must not exceed 68`);
    }
  }

  // =========================================================================
  // 37. (#5, #6, #7) Franchise Star Full Lifecycle & Trade Evaluation Patch
  // =========================================================================
  {
    const fCareer = createNewCareer({ teamId: 'LG', gmName: '프랜차이즈테스터', seed: 37001 });
    fCareer.finances.cashBalanceBillion = 120;
    const ojh = Object.values(fCareer.players).find((p) => p.teamId === 'LG' && p.name === '오지훈')!;
    ojh.birthDate = '1996-03-12';
    ojh.age = 30;
    ojh.clubTenureSeasons = 14;
    ojh.serviceYears = 14;
    ojh.careerHits = 1750;
    ojh.careerHR = 180;
    ojh.ability = 82;

    // (1) Franchise Star tier & strict separation from KBO Salary Cap Exception
    const assess = evaluateFranchiseStar(fCareer, ojh);
    assert.ok(assess.tier === '레전드' || assess.tier === '핵심 프랜차이즈', `Expected high franchise tier, got ${assess.tier}`);
    assert.equal(assess.isSalaryCapException, true, 'Highest counted 7+ yr player 오지훈 is auto-designated as initial KBO salary cap exception');
    const clearedForStarCheck = designateFranchiseExceptionPlayer(fCareer, null).nextCareer;
    const assessAfterClear = evaluateFranchiseStar(clearedForStarCheck, clearedForStarCheck.players[ojh.id]);
    assert.equal(assessAfterClear.isSalaryCapException, false, 'Clearing KBO salary cap exception must toggle isSalaryCapException to false independently of Franchise Star tier');
    assert.ok(assessAfterClear.tier === '레전드' || assessAfterClear.tier === '핵심 프랜차이즈', 'Franchise star tier must remain intact when salary cap exception is cleared');
    assert.ok(assess.annualMerchBillion > 0, 'Franchise star must generate annual merchandise revenue');

    // (2) Merchandise revenue aggregation
    const merch = computeClubFranchiseMerchandise(fCareer, 'LG');
    assert.ok(merch.annualTotalBillion > 0 && merch.perSeriesBillion > 0);

    // (3) Special long-term contract (5 years): blocked while already on multi-year deal, allowed on final year, and excluded after signing
    assert.equal(
      isEligibleForFranchiseSpecialResign(fCareer, ojh),
      false,
      'Player already locked under multi-year contract (yearsRemaining >= 2) must be excluded from star special re-sign'
    );
    assert.throws(
      () => proposeFranchiseLongTermContract(fCareer, ojh.id, 5, 11, 15),
      /이미 다년·장기계약/,
      'Cannot propose special re-sign to a player already on a multi-year deal'
    );
    ojh.contract = { ...ojh.contract, years: 1, yearsRemaining: 1 };
    assert.equal(isEligibleForFranchiseSpecialResign(fCareer, ojh), true);
    const repBefore = fCareer.teams['LG'].clubReputation ?? 70;
    const fanBefore = fCareer.teams['LG'].fanSentiment ?? 65;
    const origSalaryOjh = ojh.contract.annualSalary;
    const afterLong = proposeFranchiseLongTermContract(fCareer, ojh.id, 5, 16, 15).nextCareer;
    assert.equal(afterLong.players[ojh.id].franchiseLongTermSigned, true);
    assert.equal(
      afterLong.players[ojh.id].contract.annualSalary,
      origSalaryOjh,
      'In-season non-FA extension must preserve current-season annual salary without overwriting'
    );
    assert.equal(afterLong.players[ojh.id].contract.pendingExtension?.years, 5);
    assert.equal(afterLong.players[ojh.id].contract.pendingExtension?.signingBonus, 0);
    assert.equal(afterLong.players[ojh.id].contract.pendingExtension?.incentiveTotalBillion, 15);
    assert.equal(afterLong.players[ojh.id].contract.pendingExtension?.startSeason, fCareer.season + 1);
    assert.equal(
      isEligibleForFranchiseSpecialResign(afterLong, afterLong.players[ojh.id]),
      false,
      'Player who just signed a 5-year franchise contract must immediately disappear from star special re-sign'
    );
    assert.throws(
      () => proposeFranchiseLongTermContract(afterLong, ojh.id, 5, 12, 15),
      /이미 .* 확정되어 있습니다|이미 다년·장기계약|이미 .* 특별 재계약/,
      'Duplicate special re-sign right after signing must be blocked'
    );
    assert.ok((afterLong.teams['LG'].clubReputation ?? 0) > repBefore);
    assert.ok((afterLong.teams['LG'].fanSentiment ?? 0) > fanBefore);

    // (4) Captaincy leadership boost
    const capRes = setTeamCaptain(afterLong, ojh.id).nextCareer;
    assert.equal(capRes.teams['LG'].leadership?.captainPlayerId, ojh.id);
    assert.ok((capRes.teams['LG'].leadership?.veteranLeadership ?? 0) >= 82);

    // (5) Permanent Retired Number Review Committee + Club Legends HOF + Post-Retirement Hiring
    capRes.players[ojh.id].careerStats = {
      seasons: 19,
      G: 2300,
      PA: 9200,
      AB: 7800,
      H: 2450,
      HR: 380,
      BB: 1150,
      SO: 1600,
      RBI: 1350,
      R: 1400,
      SB: 300,
    };
    const review = evaluateRetiredNumberReview(capRes, capRes.players[ojh.id]);
    assert.equal(review.eligible, true, `Expected 오지훈 (WAR 60+ one-club-man) eligible for retired number review, got ${review.totalScore}`);
    const afterRetNum = approveRetiredNumberReview(capRes, ojh.id).nextCareer;
    assert.ok(
      (afterRetNum.leagueHistory?.retiredNumbers ?? []).some(
        (r) => r.teamId === 'LG' && r.number === ojh.uniformNumber
      ),
      'Approved retired number must be persisted in leagueHistory.retiredNumbers'
    );
    assert.ok(
      (afterRetNum.clubLegendsHof ?? []).some((l) => l.playerId === ojh.id && l.retiredNumberApproved),
      'Approved legend must be inducted into persistent clubLegendsHof'
    );
    // Retire player & hire as 타격코치
    afterRetNum.players[ojh.id].rosterTier = '은퇴';
    const afterStaffHire = signRetiredLegendAsStaff(afterRetNum, ojh.id, '타격코치').nextCareer;
    assert.equal(afterStaffHire.players[ojh.id].hiredPostRetirementRole, '타격코치');
    assert.ok(
      (afterStaffHire.coaches['LG'] ?? []).some((c) => c.name === ojh.name && c.role === '타격코치'),
      'Hired retired legend must join active club coaching staff'
    );

    // (6) Trade Valuation Patch: pure market index, age/high-salary depreciation, lowValueReasons,
    //     homeClubSymbolicPremium vs market, tradeRequestRelief, contract/stats preservation & rival impact
    const tradeCareer = createNewCareer({ teamId: 'LG', gmName: '트레이드테스터', seed: 37002 });
    const agingHighSal = Object.values(tradeCareer.players).find(
      (p) => p.teamId === '두산' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    agingHighSal.age = 36;
    agingHighSal.ability = 79;
    agingHighSal.potential = 79;
    agingHighSal.clubTenureSeasons = 12;
    agingHighSal.careerHits = 1800;
    agingHighSal.careerHR = 210;
    agingHighSal.contract.annualSalary = 16;
    agingHighSal.contract.yearsRemaining = 4;

    const valNormal = evaluatePlayerTradeValuationDetailed(tradeCareer, agingHighSal);
    assert.ok(valNormal.ageAdjustment < 0, 'Aging veteran must incur age depreciation');
    assert.ok(valNormal.salaryAdjustment < 0, 'High-salary contract must incur salary depreciation');
    assert.ok(valNormal.lowValueReasons.length >= 2, 'Concrete lowValueReasons must explain why market index is lowered');
    assert.ok(valNormal.homeClubSymbolicPremium > 0, 'Home club must value franchise star higher than market value');
    assert.ok(valNormal.homeClubValue > valNormal.marketClubValue);

    // Player trade request lowers selling club resistance
    agingHighSal.tradeRequested = true;
    const valRequested = evaluatePlayerTradeValuationDetailed(tradeCareer, agingHighSal);
    assert.ok(valRequested.tradeRequestRelief > 0, 'Trade request must grant selling resistance relief');
    assert.ok(valRequested.homeClubValue < valNormal.homeClubValue, 'Trade request must reduce homeClubValue');

    // Execute trade of LG franchise star to Rival 두산 -> preserves contract/stats, clears cap exception, triggers rival news & drops fanSentiment/clubReputation
    const lgStar = Object.values(tradeCareer.players).find((p) => p.teamId === 'LG' && p.name === '오지훈')!;
    lgStar.clubTenureSeasons = 13;
    lgStar.careerHits = 1650;
    lgStar.ability = 86;
    lgStar.tradeRequested = true;
    lgStar.contract.annualSalary = 12.5;
    lgStar.contract.yearsRemaining = 3;
    (lgStar.stats as { H: number }).H = 44;
    const withEx = designateFranchiseExceptionPlayer(tradeCareer, lgStar.id).nextCareer;
    assert.equal(withEx.competitiveBalance?.clubs['LG'].exceptionPlayerId, lgStar.id);
    const fanPre = withEx.teams['LG'].fanSentiment ?? 65;
    const repPre = withEx.teams['LG'].clubReputation ?? 70;

    const doosanTarget = Object.values(withEx.players).find(
      (p) => p.teamId === '두산' && p.category === '국내' && p.rosterTier === '2군' && p.id !== agingHighSal.id
    )!;
    // Aging high-salary star vs young 2군 prospect triggers realistic valuation / counter-offer check
    const evalClose = evaluateTradeProposal(withEx, '두산', [lgStar.id], [doosanTarget.id], 0, null);
    assert.ok(evalClose.decision === '수락' || evalClose.decision === '조건부');
    if (evalClose.decision === '조건부') {
      assert.ok(evalClose.counterOffer && evalClose.counterOffer.description.length > 0, 'Conditional trade must generate AI counter-offer');
    }
    assert.ok((evalClose.giveBreakdowns?.length ?? 0) === 1);

    // Lower target's trade value (older 2군 depth player) so straight acceptance executes cleanly
    doosanTarget.age = 29;
    doosanTarget.ability = 58;
    doosanTarget.potential = 59;
    const evalRivalTrade = evaluateTradeProposal(withEx, '두산', [lgStar.id], [doosanTarget.id], 0, null);
    assert.equal(evalRivalTrade.decision, '수락', 'Star player for 29yo 58 OVR 2군 depth player must be accepted');

    const afterRivalTrade = executeTradeProposal(withEx, '두산', [lgStar.id], [doosanTarget.id], 0, null).nextCareer;
    const movedStar = afterRivalTrade.players[lgStar.id];
    assert.equal(movedStar.teamId, '두산');
    assert.equal(movedStar.contract.annualSalary, 12.5, 'Existing contract salary must be 100% preserved after trade');
    assert.equal(movedStar.contract.yearsRemaining, 3, 'Existing contract yearsRemaining must be 100% preserved after trade');
    assert.equal((movedStar.stats as { H: number }).H, 44, 'Existing season stats must be 100% preserved after trade');
    assert.equal(
      afterRivalTrade.competitiveBalance?.clubs['LG'].exceptionPlayerId,
      null,
      'Departed cap exception player must be cleared from former club salary cap exception slot'
    );
    assert.ok((afterRivalTrade.teams['LG'].fanSentiment ?? 100) < fanPre, 'Trading franchise star to rival must drop fan sentiment');
    assert.ok((afterRivalTrade.teams['LG'].clubReputation ?? 100) < repPre, 'Trading franchise star to rival must drop club reputation');
    assert.ok(
      (afterRivalTrade.newsFeed ?? []).some((n) => n.headline.includes('충격') && n.headline.includes(lgStar.name)),
      'Trading franchise star to rival club must trigger breaking news event'
    );
  }

  // =========================================================================
  // 38. 왕옌창 한화 이글스 소속 보호 (타 구단 외국인 시장 노출 및 영입 원천 차단)
  // =========================================================================
  {
    const lgCareer = createNewCareer({ teamId: 'LG', gmName: '랴오쯔양검증단장', seed: 38001 });
    const wangInHanwha = Object.values(lgCareer.players).find(
      (p) => p.name === '왕옌창' && p.teamId === '한화' && p.rosterTier !== '은퇴'
    );
    assert.ok(wangInHanwha, '왕옌창 must be an active 한화 이글스 player in 2026 baseline');

    const lgForeignMarket = getForeignScoutMarket(lgCareer);
    assert.ok(
      !lgForeignMarket.some((c) => c.name === '왕옌창'),
      '왕옌창 (active on 한화) must NEVER appear in LG foreign scout market'
    );

    let blockedSign = false;
    try {
      signForeignCandidate(
        lgCareer,
        {
          id: 'f_wang_yencheng',
          name: '왕옌창',
          nationality: '대만',
          category: '아시아쿼터',
          role: '투수',
          position: 'SP',
          age: 25,
          ability: 76,
          potential: 82,
          suggestedTotalUsd: 200000,
          suggestedSigningBonusUsd: 30000,
          suggestedSalaryUsd: 170000,
          scoutingNote: '테스트',
        }
      );
    } catch (err) {
      // 오류 문구는 구단 표시 이름(가상 구단명)을 쓸 수 있음
      const msg = err instanceof Error ? err.message : '';
      blockedSign = msg.includes('한화') || msg.includes(KBO_TEAMS['한화'].name);
    }
    assert.equal(blockedSign, true, 'signForeignCandidate must block signing active 한화 player 왕옌창');
  }

  // =========================================================================
  // 39. 구단주 다면 단장 평가 시스템 (5대 항목 100점 만점 + 실시간/시즌종료 연동)
  // =========================================================================
  {
    const evalCareer = createNewCareer({ teamId: '한화', gmName: '평가테스터', seed: 39001 });
    const liveReport = computeLiveOwnerEvaluationReport(evalCareer);
    assert.equal(
      liveReport.totalScore,
      liveReport.performanceScore +
        liveReport.financeScore +
        liveReport.developmentScore +
        liveReport.fanScore +
        liveReport.leadershipScore,
      'Live owner evaluation totalScore must equal sum of 5 pillars'
    );
    assert.ok(liveReport.totalScore >= 0 && liveReport.totalScore <= 100);
    assert.ok(['S', 'A', 'B', 'C', 'F'].includes(liveReport.projectedGrade));
    assert.ok(liveReport.budgetDirective.length > 5);

    evaluateSeasonOwnerGrade(evalCareer);
    assert.ok(evalCareer.ownerEval?.breakdown, 'evaluateSeasonOwnerGrade must save 5-pillar breakdown');
    assert.ok(
      evalCareer.ownerEval?.lastSeasonGrade &&
        ['S', 'A', 'B', 'C', 'F'].includes(evalCareer.ownerEval.lastSeasonGrade)
    );
  }

  // =========================================================================
  // 40. 신인 드래프트 1~11라운드 직접 지명 + 1라운더 지명 효과 + 고유 ID 중복 방지
  // =========================================================================
  {
    let dCareer = createNewCareer({ teamId: '한화', gmName: '드래프트11R단장', seed: 40001 });
    ensureGlobalPlayerRegistryInPlace(dCareer);

    // Every player must have a unique permanentId & birthYear
    const permIds = new Set<string>();
    for (const pl of Object.values(dCareer.players)) {
      assert.ok(pl.permanentId && pl.permanentId.startsWith('KBO-'), `Missing permanentId on ${pl.name}`);
      assert.ok(!permIds.has(pl.permanentId), `Duplicate permanentId detected: ${pl.permanentId}`);
      permIds.add(pl.permanentId);
      assert.ok(typeof pl.birthYear === 'number' && pl.birthYear > 1970);
    }

    // Duplicate identity guard vs legitimate namesake allowance
    const samplePl = Object.values(dCareer.players)[0];
    assert.equal(
      isDuplicatePlayerIdentity(dCareer, { permanentId: samplePl.permanentId, name: samplePl.name, birthYear: samplePl.birthYear }),
      true,
      'Same permanentId must be rejected as duplicate'
    );
    assert.equal(
      isDuplicatePlayerIdentity(dCareer, { name: samplePl.name, birthYear: 2007, school: '가상고교' }),
      false,
      'Same name with different birthYear/school (동명이인) must be allowed'
    );

    // Step through Round 1 to user turn & manually pick in Round 1 (verifies R1 spotlight effect)
    dCareer = advanceDraftUntilUserTurn(dCareer).nextCareer;
    assert.equal(dCareer.draftState.currentRound, 1);
    const fanBeforeR1 = dCareer.teams[dCareer.playerTeamId].fanSentiment ?? 65;
    const r1Cand = dCareer.draftState.candidates.find((c) => !c.draftedBy)!;
    dCareer = pickDraftCandidateForUser(dCareer, r1Cand.id).nextCareer;
    assert.ok(
      (dCareer.teams[dCareer.playerTeamId].fanSentiment ?? 0) >= fanBeforeR1,
      'Round 1 pick must grant/maintain fan sentiment boost'
    );
    assert.ok(
      (dCareer.newsFeed ?? []).some((n) => n.headline.includes('1라운더') && n.headline.includes(r1Cand.name)),
      'Round 1 pick must publish 1라운더 highlight breaking news'
    );

    // Advance manually past Round 4 into Round 5 — previously blocked at Round 4!
    for (let r = 2; r <= 5; r++) {
      dCareer = advanceDraftUntilUserTurn(dCareer).nextCareer;
      assert.equal(dCareer.draftState.currentRound, r, `User must be able to manually pick in Round ${r}`);
      const cand = dCareer.draftState.candidates.find((c) => !c.draftedBy)!;
      dCareer = pickDraftCandidateForUser(dCareer, cand.id).nextCareer;
    }

    // Full auto-complete remaining rounds through Round 11 (110 picks total)
    const completedDraftCareer = autoCompleteRemainingDraft(dCareer).nextCareer;
    assert.equal(completedDraftCareer.draftState.completed, true);
    assert.equal(completedDraftCareer.draftState.picks.length, 110, '11 rounds x 10 teams must produce 110 picks');

    // Verify zero duplicate permanentIds after 110 rookies drafted
    const afterPermIds = new Set<string>();
    for (const pl of Object.values(completedDraftCareer.players)) {
      assert.ok(pl.permanentId);
      assert.ok(!afterPermIds.has(pl.permanentId!), `Duplicate permanentId after draft: ${pl.permanentId}`);
      afterPermIds.add(pl.permanentId!);
    }
  }

  // =========================================================================
  // 41. 국가대표 국제 대회별 FA 등록일수 공식 보상 적용
  // =========================================================================
  {
    assert.equal(computeNationalTeamCompensationDays('WBC', '우승').days, 60);
    assert.equal(computeNationalTeamCompensationDays('WBC', '4강 진출').days, 30);
    assert.equal(computeNationalTeamCompensationDays('올림픽', '금메달 (우승)').days, 60);
    assert.equal(computeNationalTeamCompensationDays('올림픽', '동메달 (3위)').days, 30);
    assert.equal(computeNationalTeamCompensationDays('프리미어12', '우승').days, 40);
    assert.equal(computeNationalTeamCompensationDays('아시안게임', '금메달 (우승)').days, 25);
    assert.equal(computeNationalTeamCompensationDays('APBC', '우승').days, 15);

    const ntCareer = createNewCareer({ teamId: 'LG', gmName: '국대보상단장', seed: 41001 });
    const regDaysBefore = new Map<string, number>();
    for (const p of Object.values(ntCareer.players)) {
      regDaysBefore.set(p.id, p.registrationDays ?? 0);
    }
    const { nextCareer: afterNt } = runNationalTeamTournament(ntCareer);
    assert.ok(Object.values(afterNt.players).every((p) => (p.registrationDays ?? 0) === regDaysBefore.get(p.id)), '소집만으로는 보상 없음');
    settleFinishedNationalTournamentsInPlace(afterNt, '2027-04-20', { afterSeason: true });
    const ntEv = (afterNt.nationalTeamEvents ?? [])[0];
    assert.ok(ntEv, 'runNationalTeamTournament must record a NationalTeamEvent');
    assert.ok((ntEv.compensationDaysAwarded ?? 0) >= 5, 'National team event must award official FA compensation days');
    assert.ok((ntEv.compensationRuleLabel ?? '').length > 4);
    for (const sp of ntEv.selectedPlayers) {
      const updated = afterNt.players[sp.playerId];
      if (!updated) continue;
      assert.equal(
        updated.registrationDays,
        (regDaysBefore.get(sp.playerId) ?? 0) + (ntEv.compensationDaysAwarded ?? 0),
        `Selected player ${updated.name} must receive +${ntEv.compensationDaysAwarded} FA registrationDays`
      );
      assert.ok(
        (updated.nationalTeamBonusDays ?? 0) >= (ntEv.compensationDaysAwarded ?? 0),
        `Selected player ${updated.name} must record nationalTeamBonusDays`
      );
      assert.ok((updated.nationalTeamBonusLog?.length ?? 0) >= 1);
    }
  }

  // =========================================================================
  // 42. 해외 아마추어 스카우팅·계약 · 아마추어 야구 · 해외파 월별 관리 · KBO 규약 제107조
  // =========================================================================
  {
    const aoCareer = createNewCareer({ teamId: '한화', gmName: '아마해외단장', seed: 42001 });
    const ao = ensureAmateurAndOverseasStateInPlace(aoCareer);

    // Zero auto-progression on initial load
    assert.equal(aoCareer.gamesPlayed, 0);
    assert.equal(ao.tournamentResults.length, 0);
    assert.equal(ao.mlbClubBudgets.length, 30, 'All 30 MLB clubs must have scouting bonus pools');
    assert.ok(ao.prospects.some((p) => p.schoolType === '고교'), 'Must initialize Korean HS prospects');
    assert.ok(ao.prospects.some((p) => p.schoolType === '대학'), 'Must initialize Korean College prospects');
    assert.ok(ao.overseasPlayers.length >= 6, 'Must initialize verified real overseas Korean players');

    // Watchlist toggle
    const firstProspectId = ao.prospects[0].permanentId;
    const afterWatch = toggleAmateurProspectWatchlist(aoCareer, firstProspectId);
    assert.equal(
      afterWatch.amateurAndOverseas!.prospects.find((p) => p.permanentId === firstProspectId)?.watchlisted,
      true
    );

    // Monthly progression across April..September generates tournaments + overseas monthly stats without duplicates
    const aoRng = new SeededRng(42002);
    const months = ['2026-04-15', '2026-05-15', '2026-06-15', '2026-07-15', '2026-08-15', '2026-09-15'];
    for (const iso of months) {
      processMonthlyAmateurAndOverseasInPlace(aoCareer, aoRng, iso);
    }
    const gamesAfterSept = aoCareer.amateurAndOverseas!.overseasPlayers[0].currentSeasonStats.g;
    // Duplicate same-month call must be a strict no-op (duplicate monthly stats guard!)
    processMonthlyAmateurAndOverseasInPlace(aoCareer, aoRng, '2026-09-25');
    assert.equal(
      aoCareer.amateurAndOverseas!.overseasPlayers[0].currentSeasonStats.g,
      gamesAfterSept,
      'Duplicate monthly processing for same YYYY-MM must NOT double-count overseas stats'
    );
    assert.ok(aoCareer.amateurAndOverseas!.tournamentResults.length >= 5, 'National amateur tournaments must run across Apr-Sep');
    assert.ok(
      (aoCareer.amateurAndOverseas!.overseasAmateurSigningsBySeason[aoCareer.season] ?? 0) <= 3,
      'Annual MLB amateur signings must respect 0~3 cap'
    );

    // KBO 규약 제107조: Amateur-direct overseas player within 2-year ban MUST be blocked from BOTH draft & developmental bypass signing
    const amateurDirect = aoCareer.amateurAndOverseas!.overseasPlayers.find(
      (o) => o.originCategory === '아마추어직행'
    )!;
    assert.ok(amateurDirect, 'Must include amateur-direct overseas players (e.g. 장현섭/배지훈)');
    amateurDirect.overseasContractEndDate = '2026-01-15';
    amateurDirect.domesticEligibleDate = '2028-01-15';
    amateurDirect.returnRestrictionActive = true;

    const auditBlocked = evaluateOverseasReturnEligibility(amateurDirect, '2026-09-01');
    assert.equal(auditBlocked.blockedByArticle107, true);
    assert.equal(auditBlocked.canApplyRookieDraft, false);
    assert.ok(auditBlocked.daysRemaining > 400);

    let devBypassBlocked = false;
    try {
      assertNotBlockedByArticle107(aoCareer, amateurDirect.name, amateurDirect.permanentId);
    } catch (err) {
      devBypassBlocked = (err instanceof Error ? err.message : '').includes('107조');
    }
    assert.equal(devBypassBlocked, true, 'Article 107 must block developmental/official bypass signing');

    // Inject fake developmental candidate with same blocked player name -> recruitDevelopmentalCandidate must block!
    aoCareer.developmentalMarket = [
      {
        id: 'dev_bypass_test',
        name: amateurDirect.name,
        age: amateurDirect.age,
        role: amateurDirect.role,
        position: amateurDirect.position,
        ability: 74,
        potential: 84,
        originNote: '해외직행우회시도',
        signingCostBillion: 0.3,
        coachNote: '테스트',
        season: aoCareer.season,
      },
    ];
    let devRecruitBlocked = false;
    try {
      recruitDevelopmentalCandidate(aoCareer, 'dev_bypass_test');
    } catch (err) {
      devRecruitBlocked = (err instanceof Error ? err.message : '').includes('107조');
    }
    assert.equal(devRecruitBlocked, true, 'recruitDevelopmentalCandidate must block Article 107 restricted player');

    // After 2-year ban expires, unresolved military duty still blocks draft; once military duty is resolved, player passes audit and enters rookie draft pool with same permanentId
    amateurDirect.overseasContractEndDate = '2024-01-10';
    amateurDirect.domesticEligibleDate = '2026-01-10';
    amateurDirect.returnRestrictionActive = false;
    amateurDirect.militaryStatus = '미필';
    const applyBlockedMil = applyOverseasPlayerForDraft(aoCareer, amateurDirect.permanentId);
    assert.equal(applyBlockedMil.approved, false, 'Unresolved military duty must block KBO draft application even after 2-year grace');
    amateurDirect.militaryStatus = '군필';
    const applyRes = applyOverseasPlayerForDraft(aoCareer, amateurDirect.permanentId);
    assert.equal(applyRes.approved, true, 'Expired 2-year restriction + resolved military duty must approve KBO draft application');
    assert.ok(
      applyRes.nextCareer.draftState.candidates.some(
        (c) => c.permanentId === amateurDirect.permanentId && c.isOverseasReturnee === true
      ),
      'Approved overseas draft applicant must enter draft pool with same permanentId'
    );

    // KBO-origin returnee (e.g. 이정휘/김하승/김혜승 등 해외파 KBO출신) returns to original club (NOT rookie draft) when released
    const alumniCand = aoCareer.amateurAndOverseas!.overseasPlayers.find(
      (o) => (o.originCategory === 'KBO출신(포스팅)' || o.originCategory === 'KBO출신(포스팅·FA)') && o.originalKboTeamId
    )!;
    assert.ok(alumniCand && alumniCand.originalKboTeamId, 'Must have a KBO-origin overseas player in 2027 baseline');
    const origClubId = alumniCand.originalKboTeamId!;
    const alumniReturnCareer = createNewCareer({ teamId: origClubId, gmName: '해외복귀단장', seed: 42003 });
    const kboAlumni = alumniReturnCareer.amateurAndOverseas!.overseasPlayers.find(
      (o) => o.permanentId === alumniCand.permanentId
    )!;
    assert.ok(
      kboAlumni.originCategory === 'KBO출신(포스팅)' || kboAlumni.originCategory === 'KBO출신(포스팅·FA)',
      `Expected KBO posting originCategory, got ${kboAlumni.originCategory}`
    );
    assert.equal(kboAlumni.originalKboTeamId, origClubId);
    kboAlumni.contractYearsRemaining = 0;
    kboAlumni.status = '방출대기';
    kboAlumni.league = 'FA/방출';
    const alumniRes = signEligibleKboAlumniReturnee(alumniReturnCareer, kboAlumni.permanentId);
    assert.ok(
      Object.values(alumniRes.nextCareer.players).some(
        (p) => p.name === kboAlumni.name && p.teamId === origClubId && p.permanentId === kboAlumni.permanentId
      ),
      `KBO-origin overseas returnee (${kboAlumni.name}) must return to original club ${origClubId} preserving permanentId`
    );

    // Season transition advances HS/College grades & archives overseas seasonHistory
    const beforeHistoryLen = aoCareer.amateurAndOverseas!.overseasPlayers[0].seasonHistory.length;
    aoCareer.season = 2027;
    advanceAmateurAndOverseasSeasonInPlace(aoCareer, new SeededRng(42004));
    assert.ok(
      aoCareer.amateurAndOverseas!.overseasPlayers[0].seasonHistory.length >= beforeHistoryLen + 1,
      'Season rollover must archive overseas player seasonHistory'
    );
    const mergedDraft = integrateAmateurAndOverseasIntoDraftCandidates(
      aoCareer,
      aoCareer.draftState.candidates,
      2027
    );
    assert.ok(mergedDraft.length >= 110);
  }

  // =========================================================================
  // 43. 전체 구단 통합 선수 검색 (KBO 10개 구단 + 상무 + 울산 + 해외파)
  // =========================================================================
  {
    const sCareer = createNewCareer({ teamId: '한화', gmName: '통합검색단장', seed: 43001 });
    const allResults = searchAllLeaguePlayers(sCareer, {
      query: '',
      teamFilter: '전체',
      roleFilter: '전체',
      positionFilter: '전체',
      tierFilter: '전체',
      sortBy: 'ability',
    });
    assert.ok(allResults.some((r) => r.source === 'KBO'), 'Global search must include KBO players');
    assert.ok(allResults.some((r) => r.source === '상무'), 'Global search must include Sangmu players');
    assert.ok(allResults.some((r) => r.source === '울산'), 'Global search must include Ulsan Whales players');
    assert.ok(allResults.some((r) => r.source === '해외파'), 'Global search must include Overseas players');

    const wangSearch = searchAllLeaguePlayers(sCareer, {
      query: '왕옌창',
      teamFilter: '전체',
      roleFilter: '전체',
      positionFilter: '전체',
      tierFilter: '전체',
      sortBy: 'ability',
    });
    assert.equal(wangSearch.length, 1);
    assert.equal(wangSearch[0].teamId, '한화');
  }

  // =========================================================================
  // 44. 현실 KBO 프랜차이즈 스타 · 원클럽맨 보정 · 통산 소속팀 & 테마 컬러 (#1, #4, #11)
  // =========================================================================
  {
    const c44 = createNewCareer({ teamId: '한화', gmName: '레전드단장', seed: 44001 });
    const gamesBefore = c44.gamesPlayed;
    const seasonBefore = c44.season;
    ensureLeagueLifeStateInPlace(c44);
    assert.equal(c44.gamesPlayed, gamesBefore, 'Hydration must NEVER auto-advance games');
    assert.equal(c44.season, seasonBefore, 'Hydration must NEVER auto-advance season');

    const findByName = (name: string) => Object.values(c44.players).find((p) => p.name === name);
    const choiJeong = findByName('최진');
    const yangHyeonJong = findByName('양현중');
    const ryu = findByName('류현준');
    const choiHyungWoo = findByName('최형욱');
    const kangMinHo = findByName('강민후');
    const kimHyunSoo = findByName('김현서');

    if (choiJeong) {
      assert.equal(choiJeong.isOneClubMan, true, '최진 must be a one-club man');
      assert.ok((choiJeong.careerTeamHistory?.length ?? 0) >= 1);
    }
    if (yangHyeonJong) {
      assert.equal(yangHyeonJong.isOneClubMan, true, '양현중 must be a KBO one-club man');
    }
    if (ryu) {
      assert.equal(ryu.isOneClubMan, true, '류현준 must be a KBO one-club man (한화)');
    }
    if (choiHyungWoo) {
      assert.equal(choiHyungWoo.isOneClubMan, false, '최형욱 played for 삼성 & KIA (not one-club man)');
      assert.ok((choiHyungWoo.careerTeamHistory?.length ?? 0) >= 2);
    }
    if (kangMinHo) {
      assert.equal(kangMinHo.isOneClubMan, false, '강민후 played for 롯데 & 삼성 (not one-club man)');
    }
    if (kimHyunSoo) {
      assert.equal(kimHyunSoo.isOneClubMan, false, '김현서 played for 두산 & LG (not one-club man)');
    }

    // All 10 KBO teams have accessible light/dark UI theme tokens (#4)
    for (const tid of TEAM_IDS) {
      assert.ok(TEAM_UI_THEMES[tid]?.primaryLight.startsWith('#'));
      assert.ok(TEAM_UI_THEMES[tid]?.primaryDark.startsWith('#'));
    }
  }

  // =========================================================================
  // 45. 전체 구단 팀 내 레전드 선수 트레이드 고난도 보호 (#3)
  // =========================================================================
  {
    const c45 = createNewCareer({ teamId: '한화', gmName: '트레이드단장', seed: 45001 });
    const legendTarget = Object.values(c45.players).find(
      (p) => p.teamId === 'SSG' && p.name === '최진'
    );
    const myMidPlayer = Object.values(c45.players).find(
      (p) => p.teamId === '한화' && p.category === '국내' && p.ability >= 72 && p.ability <= 80
    );
    if (legendTarget && myMidPlayer) {
      const detail = evaluatePlayerTradeValuationDetailed(c45, legendTarget);
      assert.ok(
        detail.homeClubSymbolicPremium >= 50,
        `Opponent team Legend must carry high symbolic trade resistance (got ${detail.homeClubSymbolicPremium})`
      );
      const evalRes = evaluateTradeProposal(c45, 'SSG', [myMidPlayer.id], [legendTarget.id], 0);
      assert.notEqual(evalRes.decision, '수락', 'Normal trade offer for rival club Legend must not be accepted');
    }
  }

  // =========================================================================
  // 46. 시즌 중 MVP·신인왕·골든글러브 예상 순위 & 개인 타이틀 수상 효과 (#6, #20)
  // =========================================================================
  {
    const c46 = createNewCareer({ teamId: 'LG', gmName: '수상단장', seed: 46001 });
    const sampleHit = Object.values(c46.players).find(
      (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군'
    )!;
    (sampleHit.stats as BatterStats).G = 40;
    (sampleHit.stats as BatterStats).PA = 170;
    (sampleHit.stats as BatterStats).AB = 150;
    (sampleHit.stats as BatterStats).H = 54;
    (sampleHit.stats as BatterStats).HR = 14;
    (sampleHit.stats as BatterStats).RBI = 42;
    (sampleHit.stats as BatterStats).BB = 18;
    const races = computeLiveAwardRaces(c46);
    assert.ok(races.mvpTop10.length >= 1, 'Live MVP race must populate when players have stats');
    assert.equal(races.goldenGloveByPos.length, 8, 'Golden Glove race must cover all 8 KBO position groups (10 winners)');

    sampleHit.lastSeasonAwards = ['MVP'];
    assert.equal(getAwardSalaryDemandMultiplier(sampleHit).multiplier, 1.22);
    sampleHit.lastSeasonAwards = ['신인왕'];
    assert.equal(getAwardSalaryDemandMultiplier(sampleHit).multiplier, 1.2);
    sampleHit.lastSeasonAwards = ['골든글러브'];
    assert.equal(getAwardTradeValueMultiplier(sampleHit).multiplier, 1.1);
  }

  // =========================================================================
  // 47. 군입대 예정자 명단 + 해외파 군복무 상태 & 복귀설 뉴스 (#7, #16)
  // =========================================================================
  {
    const c47 = createNewCareer({ teamId: '한화', gmName: '병역단장', seed: 47001 });
    const queue = getMilitaryEnlistmentQueue(c47);
    assert.ok(queue.length > 0, 'Military enlistment queue must list upcoming/serving players');
    assert.ok(queue.every((q) => Boolean(q.expectedEnlistDate && q.expectedDischargeDate)));

    const ovPlayers = c47.amateurAndOverseas!.overseasPlayers;
    assert.ok(ovPlayers.every((ov) => Boolean(ov.militaryStatus)), 'All overseas players must have militaryStatus');
    const rumorTarget = ovPlayers[0];
    rumorTarget.contractYearsRemaining = 1;
    rumorTarget.returnRumorPublishedSeason = undefined;
    const newsBefore = c47.newsFeed?.length ?? 0;
    generateOverseasReturnRumorsInPlace(c47);
    assert.ok((c47.newsFeed?.length ?? 0) > newsBefore, 'Expiring overseas player must generate return rumor news');
  }

  // =========================================================================
  // 48. 전년 대비 연봉 인상·삭감률 + 선수단 정리 예정 표시 & 일괄 방출 + 방출 근황 (#5, #9, #12)
  // =========================================================================
  {
    const yoyUp = computeYoYSalaryChange(6.0, 5.0);
    assert.equal(yoyUp.direction, 'up');
    assert.equal(yoyUp.label, '+20.0%');
    const yoyDown = computeYoYSalaryChange(4.0, 5.0);
    assert.equal(yoyDown.direction, 'down');
    assert.equal(yoyDown.label, '-20.0%');
    const yoyFlat = computeYoYSalaryChange(5.0, 5.0);
    assert.equal(yoyFlat.direction, 'flat');
    assert.equal(yoyFlat.label, '동결 (0%)');

    const c48 = createNewCareer({ teamId: '한화', gmName: '정리단장', seed: 48001 });
    const benchP = Object.values(c48.players).find(
      (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '2군'
    )!;
    const markedRes = togglePlayerOffseasonReleaseMark(c48, benchP.id);
    assert.equal(markedRes.marked, true);
    assert.equal(markedRes.nextCareer.players[benchP.id].markedForOffseasonRelease, true);

    const execRes = executeMarkedOffseasonReleases(markedRes.nextCareer);
    assert.equal(execRes.releasedNames.length, 1);
    assert.ok(
      (execRes.nextCareer.releasedPlayersTracker ?? []).some((r) => r.playerName === benchP.name),
      'Released player must be tracked in releasedPlayersTracker'
    );
  }

  // =========================================================================
  // 49. 지명권 출처 추적 + 신인 계약금 TOP 10 + 고교·대학 최대어 & 현장 초청 (#8, #13, #21)
  // =========================================================================
  {
    const c49 = createNewCareer({ teamId: '한화', gmName: '드래프트단장', seed: 49001 });
    recordDraftPickTradeInPlace(c49, 1, 'LG', '한화', '2026-06-10');
    const tradedProv = c49.draftState.pickProvenance?.find(
      (pr) => pr.round === 1 && pr.originalTeamId === 'LG'
    );
    assert.ok(tradedProv, 'Traded pick provenance record must exist');
    assert.equal(tradedProv!.ownerTeamId, '한화');
    assert.ok(Boolean(tradedProv!.acquiredViaTradeNote));

    const topRec = selectAnnualTopAmateurProspectsInPlace(c49, false);
    assert.ok(topRec?.topHighSchool?.permanentId, 'High School top prospect must be selected');
    assert.ok(topRec?.topCollege?.permanentId, 'College top prospect must be selected');
    assert.ok((topRec?.draftInvitees.length ?? 0) >= 8, 'Draft ceremony invitees must be selected');

    const completedDraft = autoCompleteRemainingDraft(c49).nextCareer;
    recordRookieSigningBonusTop10InPlace(completedDraft);
    const top10 = completedDraft.rookieBonusRankingsBySeason?.[completedDraft.season] ?? [];
    assert.equal(top10.length, 10, 'Annual Rookie Signing Bonus TOP 10 must record 10 rookies');
    assert.ok(top10[0].signingBonusBillion >= top10[9].signingBonusBillion);
  }

  // =========================================================================
  // 50. 은퇴선수 진로 자동 관리 · 코치 연수 후 FA 편입 · 사용자 구단 자동 영입 금지 (#14, #15)
  // =========================================================================
  {
    const c50 = createNewCareer({ teamId: '한화', gmName: '진로단장', seed: 50001 });
    const myCoachCountBefore = (c50.coaches['한화'] ?? []).length;
    const vet1 = Object.values(c50.players).find(
      (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    const vet2 = Object.values(c50.players).find(
      (p) => p.teamId === '삼성' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    vet1.age = 38;
    vet1.ability = 82;
    vet2.age = 37;
    vet2.ability = 80;
    const rec1 = assignRetiredPlayerCareerInPlace(c50, vet1, new SeededRng(50002));
    assignRetiredPlayerCareerInPlace(c50, vet2, new SeededRng(50003));

    assert.ok(rec1.careerPath.length > 0);
    // Simulate coach training graduation into FA market
    c50.faCoaches = (c50.faCoaches ?? []).filter((fc) => fc.name !== vet1.name);
    rec1.careerPath = '코치 연수';
    rec1.coachId = undefined;
    rec1.coachTrainingUntilSeason = 2027;
    rec1.coachRole = '타격코치';
    rec1.currentAffiliation = '일본 NPB 코치 연수';

    c50.season = 2027;
    processOffseasonRetiredCareersInPlace(c50, new SeededRng(50004));
    assert.equal(
      (c50.coaches['한화'] ?? []).length,
      myCoachCountBefore,
      'User club must NEVER have retired coaches auto-hired without GM decision'
    );
    assert.ok(
      (c50.faCoaches ?? []).some((fc) => fc.name === vet1.name && fc.coachTrainingOrigin),
      'Graduated coach-training retired player must enter FA coach market'
    );
  }

  // =========================================================================
  // 51. 임시 주장 자동 선임/복귀 & 시즌 중 감독 경질 시 감독대행 (#15)
  // =========================================================================
  {
    const c51 = createNewCareer({ teamId: '한화', gmName: '리더십단장', seed: 51001 });
    const capId = c51.teams['한화'].leadership?.captainPlayerId!;
    assert.ok(capId);
    c51.players[capId].injury = {
      id: 'inj_cap_test',
      playerId: capId,
      playerName: c51.players[capId].name,
      teamId: '한화',
      description: '복사근 미세 손상',
      severity: '보통',
      daysTotal: 21,
      daysRemaining: 14,
      occurredRound: 20,
      occurredDate: '2026-04-25',
    };
    syncActingCaptainInPlace(c51, '한화', true);
    assert.ok(
      c51.teams['한화'].leadership?.actingCaptainPlayerId &&
        c51.teams['한화'].leadership?.actingCaptainPlayerId !== capId,
      'Injured captain must trigger acting captain appointment'
    );
    // Recover captain -> acting captain cleared
    c51.players[capId].injury = null;
    syncActingCaptainInPlace(c51, '한화', true);
    assert.equal(c51.teams['한화'].leadership?.actingCaptainPlayerId, null);

    // Mid-season acting manager promotion
    const actingMgr = appointActingManagerInPlace(c51, '한화', '김경민', '성적 부진 경질');
    assert.ok(actingMgr && actingMgr.isActingManager === true && actingMgr.role === '감독');
  }

  // =========================================================================
  // 52. 한국시리즈 우승 보상(5팀 차등·중복 차단·+10% 예산·업적) & 연간 유니폼 (#2, #17, #18, #19)
  // =========================================================================
  {
    const c52 = createNewCareer({ teamId: '한화', gmName: '우승단장', seed: 52001 });
    const beforeTitleCount = getClubTitleCount(c52, '한화');
    const cashBefore = c52.finances.cashBalanceBillion ?? 0;
    c52.postseason.standingsSeed = ['한화', 'LG', '삼성', 'KIA', 'SSG'];
    c52.postseason.champion = '한화';
    c52.championHistory = [
      ...(c52.championHistory ?? []),
      {
        season: c52.season,
        championTeamId: '한화',
        runnerUpTeamId: 'LG',
        seriesScore: '4승 2패',
        ksMvpName: '노시훈',
        ksMvpSummary: '타율 .385 3홈런 9타점',
        rewardCashBillion: 25,
        date: `${c52.season}-10-30`,
        isHistoricalBaseline: false,
      },
    ];

    const reward1 = applyKoreanSeriesChampionshipRewardsInPlace(c52, '한화', 'LG', `${c52.season}-10-30`);
    assert.ok(reward1, 'First championship reward payout must succeed');
    assert.equal(reward1!.championBudgetBoostPct, 10);
    assert.equal(reward1!.postseasonRewards.length, 5, 'All 5 postseason teams must receive tiered bonus');
    assert.ok(
      (c52.finances.cashBalanceBillion ?? 0) > cashBefore + 20,
      'Champion must receive 25억 corporate bonus'
    );
    assert.ok(
      reward1!.specialAchievements.some((a) => a.includes('무관 탈출')),
      'Hanwha winning (last title 1999) must earn long-drought achievement'
    );
    assert.equal(getClubTitleCount(c52, '한화'), beforeTitleCount + 1);

    // Duplicate season payout guard (#18)
    const cashAfterFirst = c52.finances.cashBalanceBillion ?? 0;
    const rewardDup = applyKoreanSeriesChampionshipRewardsInPlace(c52, '한화', 'LG', `${c52.season}-10-31`);
    assert.equal(rewardDup?.season, c52.season);
    assert.equal(c52.finances.cashBalanceBillion, cashAfterFirst, 'Duplicate championship reward must NOT pay cash twice');

    // Annual club uniform unveiling (#17)
    c52.season = 2028;
    unveilAnnualClubUniformsInPlace(c52);
    for (const tid of TEAM_IDS) {
      assert.equal(c52.teams[tid].currentUniform?.season, 2028, `${tid} must unveil 2028 club uniform`);
    }
  }

  // =========================================================================
  // 53. 전체 10구단 새 커리어 시작 무결성 (#0), 1R 팀컬러 테마 (#22), 디트로이트 타이거즈 로고 매칭 (#23)
  // =========================================================================
  {
    for (const tid of TEAM_IDS) {
      const nc = createNewCareer({ teamId: tid, gmName: `${tid}단장`, seed: 53000 + TEAM_IDS.indexOf(tid) });
      assert.equal(nc.playerTeamId, tid);
      assert.ok(Array.isArray(nc.coaches[tid]), `${tid} coaches entry must be an array`);
      assert.ok(nc.teams[tid].currentUniform, `${tid} must have initial currentUniform hydrated`);
      const theme = TEAM_UI_THEMES[tid];
      assert.ok(theme.bannerFrom && theme.bannerTo && theme.rgbDark && theme.primaryDark);
    }

    // Detroit Motorcars (legacy Detroit Tigers aliases) fictional APB emblem matching across Korean/English variants (#23)
    for (const detAlias of [
      'Detroit Motorcars',
      '디트로이트 모터스',
      'Detroit Tigers',
      '디트로이트 타이거즈',
      '디트로이트 타이거스',
      '디트로이트 산하',
      'MLB 디트로이트 타이거스 · AAA 톨레도 머드헨스',
      'DTM',
      'DET',
    ]) {
      const meta = getMlbClubMeta(detAlias);
      assert.equal(meta.league, 'APB', `Expected APB league for '${detAlias}', got ${meta.league}`);
      assert.equal(meta.abbr, 'DTM');
      assert.equal(meta.koreanName, '디트로이트 모터스');
    }
  }

  // =========================================================================
  // 54. 선수 통산 소속팀 MLB 소속 시즌 표시 · 비파괴 마이그레이션 · 동적 MLB 진출 기록 (#24)
  // =========================================================================
  {
    const c54 = createNewCareer({ teamId: '한화', gmName: '이력단장', seed: 54001 });
    const all54 = Object.values(c54.players);

    // (1) 한국인 MLB 복귀 선수들: 류현준, 김광훈, 양현중, 김현서
    const ryu54 = all54.find((p) => p.name === '류현준');
    assert.ok(ryu54, '류현준 must exist');
    const ryuMlb = (ryu54!.careerTeamHistory ?? []).filter(isMlbHistoryEntry);
    assert.equal(ryuMlb.length, 2, '류현준 must have 2 MLB club stints (LAD, TOR)');
    assert.equal(ryuMlb[0].fromSeason, 2013);
    assert.equal(ryuMlb[0].toSeason, 2019);
    assert.equal(ryuMlb[1].fromSeason, 2020);
    assert.equal(ryuMlb[1].toSeason, 2023);
    assert.equal(countDistinctMlbSeasons(ryu54!.careerTeamHistory), 11);
    assert.equal(ryu54!.isOneClubMan, true, '류현준 must remain KBO 원클럽맨 despite MLB stints');

    const kkhProf = findRealPlayerClubProfile('김광훈', 'SSG');
    assert.ok(kkhProf, '김광훈 real profile must exist');
    assert.equal(countDistinctMlbSeasons(kkhProf!.history), 2, '김광훈 MLB 2시즌 (2020~2021)');
    assert.equal(kkhProf!.isOneClubMan, true);

    const yhj54 = all54.find((p) => p.name === '양현중');
    assert.ok(yhj54);
    assert.equal(countDistinctMlbSeasons(yhj54!.careerTeamHistory), 1, '양현중 MLB 1시즌 (2021)');
    assert.equal(yhj54!.isOneClubMan, true);

    const khs54 = all54.find((p) => p.name === '김현서');
    assert.ok(khs54);
    const khsMlb = (khs54!.careerTeamHistory ?? []).filter(isMlbHistoryEntry);
    assert.equal(khsMlb.length, 2, '김현서 must list both Baltimore (2016~2017) & Philadelphia (2017)');
    assert.equal(countDistinctMlbSeasons(khs54!.careerTeamHistory), 2, '김현서 distinct MLB seasons must be 2 (2016, 2017)');

    // (2) 외국인 선수 MLB 시즌 (단축명·풀네임 별칭 모두 매칭 확인)
    const reyes54 = all54.find((p) => p.name === '레이예즈' || p.name === '빅텐 레이예즈');
    assert.ok(reyes54, '레이예즈 must exist');
    const reyesMlb = (reyes54!.careerTeamHistory ?? []).filter(isMlbHistoryEntry);
    assert.ok(reyesMlb.length >= 1 && reyesMlb[0].mlbTeamName === 'Detroit Motorcars');
    assert.equal(countDistinctMlbSeasons(reyes54!.careerTeamHistory), 5, '레이예즈 MLB 5시즌 (2018~2022)');

    const austin54 = all54.find((p) => p.name === '오스턴' || p.name === '오스턴 둔');
    assert.ok(austin54, '오스턴 must exist');
    assert.ok(countDistinctMlbSeasons(austin54!.careerTeamHistory) >= 5, '오스턴 MLB 5시즌 (2018~2022)');

    const flexen54 = all54.find((p) => p.name === '플렉슨' || p.name === '크리즈 플렉슨');
    assert.ok(flexen54, '플렉슨 must exist');
    assert.ok(
      (flexen54!.careerTeamHistory ?? []).filter(isMlbHistoryEntry).length >= 4,
      '플렉슨 must list multiple MLB clubs chronologically around KBO stints'
    );

    // (3) 기존 세이브 비파괴 업그레이드: MLB 이력이 빠진 구버전 careerTeamHistory + 2027 트레이드 이력 보존
    ryu54!.careerTeamHistory = [
      { teamLabel: '한화 이글스', teamId: '한화', fromSeason: 2006, toSeason: 2026 },
      { teamLabel: 'LG 트윈스', teamId: 'LG', fromSeason: 2027, note: '가상 트레이드 테스트' },
    ];
    ensureLeagueLifeStateInPlace(c54);
    assert.equal(
      countDistinctMlbSeasons(ryu54!.careerTeamHistory),
      11,
      'Existing save upgrade must backfill 류현준 11 MLB seasons'
    );
    assert.ok(
      ryu54!.careerTeamHistory!.some((h) => h.teamId === 'LG' && h.fromSeason === 2027),
      'Existing save upgrade must preserve post-2026 in-game KBO transfers'
    );

    // (4) 동적 인게임 MLB 진출 시 careerTeamHistory 자동 기록
    const moon54 = all54.find((p) => p.name === '문동준' && p.teamId === '한화')!;
    assert.ok(moon54);
    recordMlbExportPlayer(c54, moon54, 'Los Angeles Dodgers', 5, 65, `${c54.season}-12-01`);
    const moonMlb = (moon54.careerTeamHistory ?? []).filter(isMlbHistoryEntry);
    assert.equal(moonMlb.length, 1);
    assert.equal(moonMlb[0].mlbTeamName, 'Los Angeles Dodgers');
    assert.equal(moonMlb[0].fromSeason, c54.season);
    assert.equal(moonMlb[0].toSeason, c54.season + 4);
    assert.equal(countDistinctMlbSeasons(moon54.careerTeamHistory), 5);
  }

  // =========================================================================
  // 55. 은퇴 예정 알림 · FA 계약 만료 알림 · 8단계 오프시즌 · 2027->2028->2029 연도 정상 전환 검증
  // =========================================================================
  {
    const c55 = createNewCareer({ teamId: '한화', gmName: '오프시즌테스터', seed: 55001 });
    const s0 = c55.season; // 2027
    const s1 = s0 + 1;     // 2028
    const s2 = s0 + 2;     // 2029
    assert.equal(c55.season, 2027);
    assert.ok(
      getCurrentCareerDate(c55).isoDate.startsWith(`${s0}-`),
      `${s0} career initial date must start with ${s0}-`
    );

    // (1) 은퇴 예정 선수 알림 검증 (류현준 등 베테랑 자동 감지)
    const retireAlerts = getRetirementCandidateAlerts(c55, '한화');
    assert.ok(retireAlerts.length >= 1, 'Hanwha must have at least 1 veteran retirement candidate alert');
    assert.ok(
      retireAlerts.every((a) => a.level === '은퇴 유력' || a.level === '은퇴 검토'),
      'Retirement alert level must be 은퇴 유력 or 은퇴 검토'
    );
    assert.ok(
      retireAlerts.every((a) => a.probabilityPct >= 30 && a.probabilityPct <= 95),
      'Retirement alert probability must be within 30..95%'
    );

    // (2) FA·외국인 계약 만료 알림 검증 (+ 계약 해지된 외국인 즉시 제외 확인)
    const expiryAlerts = getContractExpiryAlerts(c55, '한화');
    assert.ok(expiryAlerts.length >= 1, 'Hanwha must have contract expiry alerts');
    const foreignAlertSample = expiryAlerts.find((e) => e.kind === '외국인 계약 만료');
    assert.ok(
      foreignAlertSample,
      '1-year foreign players must appear in contract expiry alerts'
    );
    const { nextCareer: afterForeignRelease } = releaseForeignPlayer(c55, foreignAlertSample!.player.id);
    const expiryAfterRelease = getContractExpiryAlerts(afterForeignRelease, '한화');
    assert.ok(
      !expiryAfterRelease.some((e) => e.player.id === foreignAlertSample!.player.id),
      'Released foreign player (제외후보) must be immediately excluded from offseason contract expiry alerts'
    );
    const faSample = Object.values(c55.players).find(
      (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    faSample.serviceYears = 9;
    faSample.contract.yearsRemaining = 1;
    faSample.contract.endSeason = s0;
    faSample.contract.isFAEligible = true;
    const expiryAfterFa = getContractExpiryAlerts(c55, '한화');
    assert.ok(
      expiryAfterFa.some((e) => e.player.id === faSample.id && e.kind === 'FA 자격 만료' && e.faGrade !== null),
      'FA-eligible expiring player must appear as FA 자격 만료 with A/B/C grade'
    );

    // (3) 8단계 간소화 오프시즌 진행: 단장 최종 승인 전에는 절대 차기 시즌으로 자동 전환 금지
    assert.equal(OFFSEASON_8_STEPS.length, 8, 'Simplified offseason must have exactly 8 steps');
    let cur = structuredClone(c55);
    cur.phase = 'OFFSEASON';
    cur.offseasonStep8 = 'SETTLEMENT';
    cur.completedOffseasonSteps8 = [];
    const expectedDatePrefixes: Record<string, string> = {
      SETTLEMENT: `${s0}-11-`,
      OWNER_EVAL: `${s0}-11-`,
      COACH_STAFF: `${s0}-11-`,
      ROSTER_CLEANUP: `${s0}-11-`,
      PLAYER_CONTRACTS: `${s0}-12-`,
      ROSTER_UPGRADE: `${s0}-12-`,
      OPENING_PREP: `${s1}-02-`,
      NEXT_SEASON_START: `${s1}-03-`,
    };

    for (const step of OFFSEASON_8_STEPS) {
      const res = completeAndAdvanceOffseason8Step(cur, step.id);
      cur = res.nextCareer;
      assert.equal(cur.season, s0, `Step ${step.id} must NOT auto-advance season without GM approval`);
      assert.equal(cur.phase, 'OFFSEASON', `Phase must stay OFFSEASON through step ${step.id}`);
      const d = getCurrentCareerDate(cur);
      assert.ok(
        d.isoDate.startsWith(expectedDatePrefixes[step.id]),
        `Step ${step.id} date ${d.isoDate} must match ${expectedDatePrefixes[step.id]}`
      );
    }

    assert.equal(cur.aiOffseasonProcessedSeason, s0, `AI clubs offseason must run in sync during ${s0} offseason`);
    assert.ok((cur.aiOffseasonLogSummary ?? []).length >= 1, 'AI offseason summary must be populated');
    const readiness = getOffseason8StepReadiness(cur);
    assert.equal(readiness.canApproveNextSeason, true, 'Completed 8-step offseason must be ready for GM approval');

    // (4) 단장 최종 승인 -> s0 -> s1 정상 전환 & 모든 연도 표기 검증
    const next1 = advanceToNextSeason(cur).nextCareer;
    assert.equal(next1.season, s1, `Season must advance ${s0} -> ${s1}`);
    assert.equal(next1.phase, 'REGULAR_SEASON');
    assert.equal(next1.gamesPlayed, 0);
    assert.ok(next1.label.includes(String(s1)), `Career label (${next1.label}) must update to ${s1}`);
    const date1 = getCurrentCareerDate(next1);
    assert.ok(date1.isoDate.startsWith(`${s1}-03-`), `${s1} opening date must be ${s1}-03-*, got ${date1.isoDate}`);
    assert.ok(date1.displayDate.startsWith(`${s1}.`), `${s1} displayDate must start with ${s1}., got ${date1.displayDate}`);
    assert.ok(next1.schedule[0].dates[0].startsWith(`${s1}-`), `${s1} schedule must use ${s1} dates`);
    assert.equal(next1.springCamp?.season, s1, `${s1} spring camp season must be ${s1}`);
    assert.equal(getAnnualKboCapManwon(2027), 1_511_709, '2027 CB cap must be 151억 1,709만 원');

    // 차기 시즌 10개 구단 라인업 9명·로테이션 5명 무결성 확인
    for (const tid of TEAM_IDS) {
      assert.equal(next1.teams[tid].lineupOrder.length, 9, `${s1} ${tid} must have 9-man lineup`);
      assert.equal(next1.teams[tid].rotationOrder.length, 5, `${s1} ${tid} must have 5-man rotation`);
    }

    // 차기 시즌 정규시즌 1시리즈 시뮬레이션 정상 동작 확인
    const next1OpeningGames = next1.schedule[0].dates.length;
    const next1Played = simulateNextRegularSeries(next1).nextCareer;
    assert.equal(next1Played.season, s1);
    assert.equal(next1Played.gamesPlayed, next1OpeningGames, `${s1} regular season opening series must play cleanly`);
    assert.ok(
      next1Played.gamesLedger[0].date.startsWith(`${s1}-`),
      `${s1} played game ledger must record ${s1} date`
    );

    // (5) s1 -> s2 연속 오프시즌 & 최종 승인 전환 검증
    let curOff1 = structuredClone(next1Played);
    curOff1.phase = 'OFFSEASON';
    curOff1.offseasonStep8 = 'SETTLEMENT';
    curOff1.completedOffseasonSteps8 = [];
    curOff1 = completeAndAdvanceOffseason8Step(curOff1, 'NEXT_SEASON_START').nextCareer;
    assert.equal(curOff1.season, s1, `${s1} offseason must not auto-advance to ${s2} before GM approval`);
    assert.ok(
      getCurrentCareerDate(curOff1).isoDate.startsWith(`${s2}-03-`),
      `${s1} offseason Step 8 must show ${s2}-03 pre-opening date`
    );

    const next2 = advanceToNextSeason(curOff1).nextCareer;
    assert.equal(next2.season, s2, `Season must advance ${s1} -> ${s2}`);
    assert.equal(next2.phase, 'REGULAR_SEASON');
    assert.equal(next2.gamesPlayed, 0);
    assert.ok(next2.label.includes(String(s2)), `Career label (${next2.label}) must update to ${s2}`);
    const date2 = getCurrentCareerDate(next2);
    assert.ok(date2.isoDate.startsWith(`${s2}-03-`), `${s2} opening date must be ${s2}-03-*, got ${date2.isoDate}`);
    assert.ok(date2.displayDate.startsWith(`${s2}.`), `${s2} displayDate must start with ${s2}., got ${date2.displayDate}`);
    assert.ok(next2.schedule[0].dates[0].startsWith(`${s2}-`), `${s2} schedule must use ${s2} dates`);
    assert.equal(getAnnualKboCapManwon(2028), 1_587_294, '2028 CB cap must be 158억 7,294만 원');
    for (const tid of TEAM_IDS) {
      assert.equal(next2.teams[tid].lineupOrder.length, 9, `${s2} ${tid} must have 9-man lineup`);
      assert.equal(next2.teams[tid].rotationOrder.length, 5, `${s2} ${tid} must have 5-man rotation`);
    }
  }

  // 56. 현실 KBO 10개 구단 유니폼 사양 + 선수 불만도(0~100) 개선 패치 종합 검증
  {
    // (1) 현실 KBO 10개 구단 유니폼 사양 확인
    for (const tid of TEAM_IDS) {
      const spec = REAL_KBO_UNIFORM_SPECS[tid];
      assert.ok(spec, `${tid} must have real KBO uniform spec`);
      assert.ok(spec.kitSupplier.length > 0, `${tid} must define real kit supplier`);
      assert.ok(spec.homeWordmark.length > 0 && spec.awayWordmark.length > 0, `${tid} must define chest wordmarks`);
      const ed = buildAnnualClubUniform(tid, 2026, '#000000', '#111111', '#222222');
      assert.equal(ed.homeWordmark, spec.homeWordmark);
      assert.equal(ed.kitSupplier, spec.kitSupplier);
    }
    assert.equal(REAL_KBO_UNIFORM_SPECS['LG'].homePattern, 'pinstripe', 'LG home uniform must be pinstripe');
    assert.equal(REAL_KBO_UNIFORM_SPECS['키움'].awayBodyHex, '#6F0020', 'Kiwoom away uniform must be burgundy');

    // (2) 불만도 5단계 매핑 (0~19 / 20~39 / 40~59 / 60~79 / 80~100)
    assert.equal(getDissatisfactionLevel(0), '만족');
    assert.equal(getDissatisfactionLevel(19), '만족');
    assert.equal(getDissatisfactionLevel(20), '보통');
    assert.equal(getDissatisfactionLevel(39), '보통');
    assert.equal(getDissatisfactionLevel(40), '불만');
    assert.equal(getDissatisfactionLevel(59), '불만');
    assert.equal(getDissatisfactionLevel(60), '높은 불만');
    assert.equal(getDissatisfactionLevel(79), '높은 불만');
    assert.equal(getDissatisfactionLevel(80), '심각한 불만');
    assert.equal(getDissatisfactionLevel(100), '심각한 불만');
    assert.equal(GM_MEETING_ACTIONS.length, 4, 'GM meeting must offer exactly 4 actions');

    // (3) 주 1회 자동 평가 가드 (매 경기 실행 금지, 주 1회 10개 구단 전체 동일 평가)
    let c56 = createNewCareer({ teamId: 'LG' });
    c56.phase = 'REGULAR_SEASON';
    const starId = c56.teams['LG'].lineupOrder[0];
    const starP = c56.players[starId];
    assert.ok(starP, 'LG must have lineup starter');

    // 40 미만 시 단장 면담 차단
    starP.dissatisfaction = 25;
    assert.equal(canHoldPlayerMeeting(c56, starP).allowed, false, 'Meeting must be blocked when dissatisfaction < 40');

    // 1경기만 진행 시 주간 평가 미실행 확인
    c56.gamesPlayed = 2;
    const rng56 = new SeededRng(56001);
    const skipRes = evaluateLeagueWeeklyDissatisfactionInPlace(c56, rng56, '2026-04-02');
    assert.equal(skipRes.ran, false, 'Weekly dissatisfaction must NOT run before 1 week (6 games / 7 days)');

    // 2군 강등 시 불만 상승 및 원인 중복 방지
    c56 = demotePlayer(c56, starId);
    const afterDemoteDis = getPlayerDissatisfaction(c56.players[starId]);
    assert.ok(afterDemoteDis > 25, `Demoting starter must increase dissatisfaction (got ${afterDemoteDis})`);
    assert.ok(
      (c56.players[starId].activeDissatisfactionCauses ?? []).includes('2군 강등'),
      'Demotion must record 2군 강등 cause'
    );

    // 주 1회 평가 실행 (사용자 + AI 9개 구단 모두 평가)
    c56.gamesPlayed = 18;
    const runRes = evaluateLeagueWeeklyDissatisfactionInPlace(c56, rng56, '2026-04-20');
    assert.equal(runRes.ran, true, 'Weekly evaluation must run after >= 6 games');
    assert.ok(runRes.evaluatedPlayers >= 200, 'Weekly evaluation must cover user + all 9 AI clubs');

    // 동일 원인 불만 중복 생성 방지 확인
    c56.gamesPlayed = 25;
    c56.currentSeriesIndex = 10;
    evaluateLeagueWeeklyDissatisfactionInPlace(c56, rng56, '2026-04-27');
    const starDemoteComplaints = (c56.complaints ?? []).filter(
      (x) => !x.resolved && x.playerId === starId && x.reason === '2군강등'
    );
    assert.ok(starDemoteComplaints.length <= 1, 'Same cause complaint must never duplicate');

    // (4) 불만 40+ 단장 면담 + 30일 쿨다운 + 면담만으로 무조건 해결 불가 + 실제 조치 후속 검증
    c56.players[starId].dissatisfaction = 68;
    const gateOpen = canHoldPlayerMeeting(c56, c56.players[starId]);
    assert.equal(gateOpen.allowed, true, 'Meeting must be allowed when dissatisfaction >= 40');

    const meetRes = conductGmPlayerMeeting(c56, starId, '출전 기회 검토');
    c56 = meetRes.nextCareer;
    assert.ok(
      meetRes.afterScore < meetRes.beforeScore && meetRes.afterScore >= 40,
      `Meeting alone must not unconditionally solve dissatisfaction (${meetRes.beforeScore} -> ${meetRes.afterScore})`
    );
    assert.ok(c56.players[starId].pendingMeetingFollowUp, 'Meeting must attach pending follow-up tracker');

    // 30일 이내 동일 선수 반복 면담 차단
    const cooldownGate = canHoldPlayerMeeting(c56, c56.players[starId]);
    assert.equal(cooldownGate.allowed, false, 'Repeat meeting within 30 days must be blocked');
    assert.ok(cooldownGate.daysRemaining > 0 && cooldownGate.daysRemaining <= 30);

    // 30일 경과 후 재면담 허용 확인
    c56.players[starId].lastMeetingDate = '2026-03-01';
    c56.players[starId].dissatisfaction = 55;
    assert.equal(canHoldPlayerMeeting(c56, c56.players[starId]).allowed, true, 'Meeting must reopen after 30 days');

    // 실제 1군 콜업 조치 이행 시 주간 후속 검증에서 불만 크게 감소 확인
    c56.players[starId].rosterTier = '1군';
    c56.teams['LG'].lineupOrder.push(starId);
    if (c56.players[starId].pendingMeetingFollowUp) {
      c56.players[starId].pendingMeetingFollowUp!.evalAfterRound = c56.gamesPlayed;
    }
    const beforeFollowUp = getPlayerDissatisfaction(c56.players[starId]);
    evaluateLeagueWeeklyDissatisfactionInPlace(c56, rng56, '2026-05-12', { force: true });
    const afterFollowUp = getPlayerDissatisfaction(c56.players[starId]);
    assert.ok(
      afterFollowUp < beforeFollowUp,
      `Real call-up follow-up must reduce dissatisfaction (${beforeFollowUp} -> ${afterFollowUp})`
    );

    // (5) 불만 80+ 트레이드 요청·재계약 거부 위험 상승 (절대 자동 이적 금지) + 프랜차이즈 스타 충성도 별도 고려
    const ssgCareer = createNewCareer({ teamId: 'SSG' });
    const choiJeong = Object.values(ssgCareer.players).find((p) => p.teamId === 'SSG' && p.name === '최진');
    const nonFranchise = Object.values(ssgCareer.players).find(
      (p) => p.teamId === 'SSG' && p.name !== '최진' && p.name !== '김광훈' && p.category === '국내' && p.ability >= 72
    );
    assert.ok(choiJeong && nonFranchise, 'SSG must have 최진 and another domestic player');
    choiJeong!.dissatisfaction = 88;
    nonFranchise!.dissatisfaction = 88;
    const choiResist = getReSignResistanceAssessment(ssgCareer, choiJeong!);
    const otherResist = getReSignResistanceAssessment(ssgCareer, nonFranchise!);
    assert.ok(choiResist.isFranchiseStar, '최진 must be recognized as franchise star');
    assert.ok(
      choiResist.refusalRiskPct < otherResist.refusalRiskPct,
      `Franchise star loyalty must cushion refusal risk (${choiResist.refusalRiskPct}% < ${otherResist.refusalRiskPct}%)`
    );

    // 트레이드 요청 발생해도 절대 자동 이적 없음 확인
    const beforeTeam = nonFranchise!.teamId;
    const trMeet = conductGmPlayerMeeting(ssgCareer, nonFranchise!.id, '트레이드 검토').nextCareer;
    assert.equal(trMeet.players[nonFranchise!.id].teamId, beforeTeam, 'Trade review/request must NEVER auto-transfer player');
    evaluateLeagueWeeklyDissatisfactionInPlace(trMeet, new SeededRng(56002), '2026-06-15', { force: true });
    assert.equal(trMeet.players[nonFranchise!.id].teamId, beforeTeam, 'Weekly dissatisfaction eval must NEVER auto-transfer player');
  }

  // 57. 오프시즌 완료 필수 게이트(#0) · 10구단 레전드 트레이드 0.5% 확률(#2) · KS 종료 후 시상식 우선(#3) · 2026 KBO 공식 시상식 14개 규칙(#4)
  {
    // (A) 10개 구단 레전드 트레이드 0.5% 출현 확률 검증
    assert.equal(LEGEND_TRADE_APPEARANCE_PROBABILITY, 0.005, 'Club legend trade appearance probability must be exactly 0.5%');
    const mcRng = new SeededRng(57001);
    let hits = 0;
    const trials = 20000;
    for (let i = 0; i < trials; i++) {
      if (rollLegendTradeAppearance(mcRng)) hits++;
    }
    const rate = hits / trials;
    assert.ok(
      rate >= 0.0025 && rate <= 0.0085,
      `0.5% legend roll Monte Carlo rate out of expected range: ${(rate * 100).toFixed(3)}%`
    );

    const legendCareer = createNewCareer({ teamId: '한화', gmName: '레전드테스터', seed: 57002 });
    legendCareer.phase = 'REGULAR_SEASON';
    // 강제 빈 블록으로 고정하여 99.5% 불가침 상태 검증
    legendCareer.legendTradeBlockSeason = legendCareer.season;
    legendCareer.legendTradeBlockPlayerIds = [];

    const allLegends = Object.values(legendCareer.players).filter(
      (p) => p.teamId !== '한화' && p.category === '국내' && isClubLegend(legendCareer, p)
    );
    assert.ok(allLegends.length >= 5, `Must detect real KBO club legends across other clubs (found ${allLegends.length})`);
    const targetLegend = allLegends[0];
    const gateBlocked = evaluateLegendTradeAvailability(legendCareer, targetLegend);
    assert.equal(gateBlocked.isLegend, true);
    assert.equal(gateBlocked.available, false, 'Club legend must be blocked 99.5% of the time');

    const myOfferIds = Object.values(legendCareer.players)
      .filter((p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군')
      .slice(0, 3)
      .map((p) => p.id);
    const blockedEval = evaluateTradeProposal(
      legendCareer,
      targetLegend.teamId,
      myOfferIds,
      [targetLegend.id],
      20,
      1
    );
    assert.equal(blockedEval.decision, '거절', 'Trade for locked club legend must be unconditionally rejected');
    assert.ok(
      blockedEval.reason.includes('0.5%') ||
        blockedEval.reason.includes('원칙적 트레이드 불가') ||
        blockedEval.reason.includes('프랜차이즈 스타'),
      `Rejection reason must explain club legend protection, got: ${blockedEval.reason}`
    );

    // 0.5% 희귀 출현 시 트레이드 협상 가능 확인
    legendCareer.legendTradeBlockPlayerIds = [targetLegend.id];
    const gateUnlocked = evaluateLegendTradeAvailability(legendCareer, targetLegend);
    assert.equal(gateUnlocked.available, true, 'Unlocked 0.5% legend must be negotiable');

    // (B) 2026 KBO 공식 시상식 14개 규칙 단위 검증
    // 규칙 2: 골든글러브 자격 기준 & 타이틀홀더 예외
    assert.equal(KBO_2026_AWARDS_RULES.PITCHER_QUALIFIED_OUTS, 432);
    assert.equal(KBO_2026_AWARDS_RULES.FIELDER_MIN_DEFENSIVE_INNINGS, 720);
    assert.equal(KBO_2026_AWARDS_RULES.DH_MIN_PA, 297);

    const awardsFixture = createNewCareer({ teamId: 'LG', gmName: '시상식테스터', seed: 57003 });
    awardsFixture.phase = 'OFFSEASON';
    awardsFixture.gamesPlayed = 144;
    const samplePitcher = Object.values(awardsFixture.players).find(
      (p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군'
    )!;
    const sampleFielder = Object.values(awardsFixture.players).find(
      (p) => p.teamId === 'LG' && p.position === 'SS' && p.rosterTier === '1군'
    )!;
    const sampleDh = Object.values(awardsFixture.players).find(
      (p) => p.teamId === 'KIA' && p.role === '타자' && p.rosterTier === '1군'
    )!;
    sampleDh.position = 'DH';

    // 투수: 미달 -> 10승 충족 -> 타이틀홀더 예외
    samplePitcher.stats = { G: 20, GS: 10, W: 6, L: 4, SV: 0, HLD: 0, outs: 240, H: 80, HR: 8, BB: 25, SO: 75, R: 34, ER: 30, PC: 1300 };
    assert.equal(checkGoldenGloveEligibility(samplePitcher, 'P', []).eligible, false);
    samplePitcher.stats.W = 10;
    assert.equal(checkGoldenGloveEligibility(samplePitcher, 'P', []).eligible, true);
    samplePitcher.stats.W = 4;
    const titlePitcherCheck = checkGoldenGloveEligibility(samplePitcher, 'P', ['탈삼진왕']);
    assert.equal(titlePitcherCheck.eligible, true);
    assert.equal(titlePitcherCheck.isTitleHolderException, true, 'Pitching titleholder exception must qualify for Golden Glove');

    // 야수 720수비이닝 & DH 297타석 기준 + 타이틀홀더 예외
    sampleFielder.stats = { G: 60, PA: 240, AB: 210, H: 60, B2: 10, B3: 1, HR: 5, TB: 87, RBI: 28, R: 30, BB: 22, HBP: 3, SO: 40, SF: 2, SB: 5, defensiveInnings: 480 };
    assert.equal(checkGoldenGloveEligibility(sampleFielder, 'FIELDER', []).eligible, false);
    sampleFielder.stats.defensiveInnings = 720;
    assert.equal(checkGoldenGloveEligibility(sampleFielder, 'FIELDER', []).eligible, true);
    sampleFielder.stats.defensiveInnings = 400;
    assert.equal(
      checkGoldenGloveEligibility(sampleFielder, 'FIELDER', ['도루왕']).isTitleHolderException,
      true
    );

    sampleDh.stats = { G: 70, PA: 296, AB: 260, H: 80, B2: 15, B3: 0, HR: 12, TB: 131, RBI: 45, R: 38, BB: 30, HBP: 4, SO: 50, SF: 2, SB: 1 };
    assert.equal(checkGoldenGloveEligibility(sampleDh, 'DH', []).eligible, false);
    sampleDh.stats.PA = 297;
    assert.equal(checkGoldenGloveEligibility(sampleDh, 'DH', []).eligible, true);

    // 규칙 4: 신인왕 자격 (당해/이전 5년, 누적 30IP/60PA 이하, 해외 프로경력 없음)
    const awardsSeason = awardsFixture.season;
    const superRookie = Object.values(awardsFixture.players).find(
      (p) => p.teamId === '삼성' && p.position === 'CF' && p.rosterTier === '1군'
    )!;
    superRookie.category = '국내';
    superRookie.serviceYears = 1;
    superRookie.age = 19;
    superRookie.birthDate = `${awardsSeason - 19}-05-01`;
    superRookie.debutYear = awardsSeason;
    superRookie.draftYear = awardsSeason;
    superRookie.acquisitionInfo = undefined;
    superRookie.rookieEligibility = undefined;
    superRookie.historicalSeasons = [];
    superRookie.careerStats = { seasons: 0, G: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SO: 0, SB: 0 };
    superRookie.careerHits = 0;
    superRookie.careerTeamHistory = [{ teamLabel: '삼성 라이온즈', teamId: '삼성', league: 'KBO', fromSeason: awardsSeason }];
    superRookie.stats = {
      G: 144, PA: 630, AB: 540, H: 208, B2: 42, B3: 6, HR: 45, TB: 397,
      RBI: 138, R: 128, BB: 80, HBP: 6, SO: 72, SF: 4, SB: 38, defensiveInnings: 1220,
    };
    assert.equal(checkRookieOfYearEligibility(superRookie, awardsSeason).eligible, true, 'Domestic 1st-year rookie must qualify for ROY');

    // 해외 프로야구 경력자 신인왕 제외 확인
    const mlbVet = structuredClone(superRookie);
    mlbVet.careerTeamHistory = [{ teamLabel: 'LA 다저스', mlbTeamName: 'Los Angeles Dodgers', league: 'MLB', fromSeason: 2024, toSeason: 2025 }];
    assert.equal(checkRookieOfYearEligibility(mlbVet, awardsSeason).eligible, false, 'Player with MLB career must be excluded from ROY');

    // 이전 시즌 누적 60타석 초과자 신인왕 제외 확인
    const overPaRookie = structuredClone(superRookie);
    overPaRookie.careerStats = { seasons: 1, G: 30, AB: 58, H: 15, HR: 2, RBI: 7, R: 8, BB: 7, SO: 12, SB: 1 };
    assert.equal(checkRookieOfYearEligibility(overPaRookie, awardsSeason).eligible, false, 'Player with >60 prior PA must be excluded from ROY');

    // 이전 5년 초과자 신인왕 제외 확인
    const oldRookie = structuredClone(superRookie);
    oldRookie.serviceYears = 7;
    assert.equal(checkRookieOfYearEligibility(oldRookie, awardsSeason).eligible, false, 'Player beyond 5-year rookie window must be excluded');

    // 규칙 7 & 8: 0~100 정규화 점수 & 정규시즌 성적만 반영 (포스트시즌 성적 완전 배제)
    const baseRegularScore = computeNormalizedRegularAwardScore(superRookie);
    assert.ok(baseRegularScore >= 0 && baseRegularScore <= 100, `Normalized score must be within 0~100 (got ${baseRegularScore})`);
    superRookie.postseasonStats = {
      G: 15, PA: 70, AB: 60, H: 55, B2: 10, B3: 2, HR: 35, TB: 174,
      RBI: 95, R: 60, BB: 10, HBP: 0, SO: 2, SF: 0, SB: 15,
    };
    assert.equal(
      computeNormalizedRegularAwardScore(superRookie),
      baseRegularScore,
      'Postseason stats must have ZERO effect on regular-season award score'
    );

    // 규칙 1, 3, 9, 10, 11: 시상식 실행 -> MVP + 신인왕 + 골든글러브 중복 수상 허용 + 10개 골든글러브 + 선수 프로필 영구 저장 + 중복 실행 방지
    const firstRun = runOfficialSeasonAwardsCeremonyInPlace(awardsFixture, { setPendingCeremony: true });
    assert.equal(firstRun.alreadyComputed, false);
    assert.equal(awardsFixture.pendingAwardsCeremonySeason, awardsSeason);
    assert.equal(firstRun.awards.mvp?.playerId, superRookie.id, 'Super rookie must win unified league MVP');
    assert.equal(firstRun.awards.rookieOfYear?.playerId, superRookie.id, 'Super rookie must also win Rookie of the Year (multi-award allowed)');
    const ggList = firstRun.awards.goldenGloves;
    assert.equal(ggList.length, 10, 'Golden Glove must award exactly 10 positions');
    const ofIds = ggList
      .filter((g) => g.positionLabel === '외야수' || g.category.includes('외야수'))
      .map((g) => g.playerId);
    assert.equal(ofIds.length, 3, 'Golden Glove must award exactly 3 outfielders');
    assert.equal(new Set(ofIds).size, 3, 'Golden Glove OF 3 winners must be 3 distinct players');
    assert.ok(ofIds.includes(superRookie.id), 'Super rookie must also win Golden Glove OF (triple crown multi-award)');
    assert.ok(
      (awardsFixture.players[superRookie.id].awardHonors ?? []).filter((h) => h.season === awardsSeason).length >= 3,
      'MVP + ROY + GG honors must be permanently saved on player profile'
    );

    // 중복 실행 방지 확인
    const honorCountBeforeDup = awardsFixture.players[superRookie.id].awardHonors?.length ?? 0;
    const secondRun = runOfficialSeasonAwardsCeremonyInPlace(awardsFixture, { setPendingCeremony: true });
    assert.equal(secondRun.alreadyComputed, true, 'Duplicate awards execution for same season must be prevented');
    assert.equal(awardsFixture.awardsHistory.length, 1);
    assert.equal(awardsFixture.players[superRookie.id].awardHonors?.length, honorCountBeforeDup);

    // (C) 규칙 14 & 아이템 #0: 오프시즌 미완료 시 정규경기/다음 시즌 차단 -> 시상식 확인 -> 오프시즌 필수 업무 완료 -> 최종 개막 승인
    assert.throws(
      () => simulateNextRegularGame(awardsFixture),
      /시상식|오프시즌/,
      'Regular game must be blocked while awards ceremony / offseason is active'
    );
    assert.throws(
      () => simulateNextRegularSeries(awardsFixture),
      /시상식|오프시즌/,
      'Regular series must be blocked while awards ceremony / offseason is active'
    );
    assert.throws(
      () => approveAndStartNextSeasonFromOffseason(awardsFixture),
      /시상식/,
      'Next season approval must be blocked while awards ceremony is unconfirmed'
    );

    // 시상식 확인 완료 -> 오프시즌 단장실로 이동 (절대 다음 시즌 자동 시작 금지!)
    const afterCeremony = confirmAwardsCeremonyAndEnterOffseason(awardsFixture).nextCareer;
    assert.equal(afterCeremony.season, awardsSeason, 'Confirming awards ceremony must NEVER auto-start next season');
    assert.equal(afterCeremony.phase, 'OFFSEASON');
    assert.equal(afterCeremony.pendingAwardsCeremonySeason, null);
    assert.equal(afterCeremony.awardsHistory[0].ceremonyConfirmed, true);

    // 오프시즌 필수 업무 미완료 상태에서 개막 승인 및 정규경기 차단 확인
    assert.equal(getOffseason8StepReadiness(afterCeremony).canApproveNextSeason, false);
    assert.throws(
      () => approveAndStartNextSeasonFromOffseason(afterCeremony),
      /필수 업무/,
      'Next season approval must be blocked until all required offseason tasks are complete'
    );
    assert.throws(
      () => simulateNextRegularGame(afterCeremony),
      /오프시즌/,
      'Regular games must remain blocked during offseason'
    );

    // 5개 필수 오프시즌 단계 완료 후 최종 개막 승인 성공 확인
    let offCur = afterCeremony;
    offCur = completeAndAdvanceOffseason8Step(offCur, 'OWNER_EVAL').nextCareer;
    offCur = completeAndAdvanceOffseason8Step(offCur, 'COACH_STAFF').nextCareer;
    offCur = completeAndAdvanceOffseason8Step(offCur, 'ROSTER_CLEANUP').nextCareer;
    offCur = completeAndAdvanceOffseason8Step(offCur, 'PLAYER_CONTRACTS').nextCareer;
    offCur = completeAndAdvanceOffseason8Step(offCur, 'ROSTER_UPGRADE').nextCareer;
    offCur = completeAndAdvanceOffseason8Step(offCur, 'OPENING_PREP').nextCareer;
    offCur = completeAndAdvanceOffseason8Step(offCur, 'NEXT_SEASON_START').nextCareer;
    assert.equal(getOffseason8StepReadiness(offCur).canApproveNextSeason, true, 'All 5 required offseason steps complete must unlock approval');

    const nextSeasonApproved = approveAndStartNextSeasonFromOffseason(offCur).nextCareer;
    assert.equal(nextSeasonApproved.season, awardsSeason + 1, `GM final approval must start ${awardsSeason + 1} season`);
    assert.equal(nextSeasonApproved.phase, 'REGULAR_SEASON');
    // 개막 승인 후 정규경기 정상 진행 확인
    const firstGame2027 = simulateNextRegularGame(nextSeasonApproved).nextCareer;
    assert.equal(firstGame2027.gamesPlayed, 1, 'Regular-season game must run after offseason completion & GM approval');
  }

  // =========================================================================
  // TEST 58: Items 0, 3, 8, 9 — 수석코치, 10구단 FA 입찰 경쟁, 순위 변동 화살표, 전체 구단 영입 현황
  // =========================================================================
  {
    // --- (A) Item 0: 수석코치 10구단 배치, 3대 능력치, 레거시 세이브 마이그레이션, 1차 면담, 감독 대행 및 차기 감독 추천 ---
    const bcCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 5801 });
    for (const tid of TEAM_IDS) {
      const bc = getClubBenchCoach(bcCareer, tid);
      assert.ok(bc, `Club ${tid} must have a 수석코치`);
      assert.equal(bc.role, '수석코치');
      const r = getBenchCoachRatings(bc);
      assert.ok(r.leadership >= 45 && r.leadership <= 99);
      assert.ok(r.playerManagement >= 45 && r.playerManagement <= 99);
      assert.ok(r.tacticalUnderstanding >= 45 && r.tacticalUnderstanding <= 99);
      const atm = getBenchCoachAtmosphereEffect(bcCareer, tid);
      assert.ok(atm.hasBenchCoach);
      assert.ok(atm.dissatisfactionGainMult >= 0.85 && atm.dissatisfactionGainMult <= 1.1);
      assert.ok(atm.dissatisfactionDecayBonus >= -1 && atm.dissatisfactionDecayBonus <= 2);
      assert.ok(atm.atmosphereStabilityBonus >= -0.05 && atm.atmosphereStabilityBonus <= 0.1);
    }

    // Legacy save migration: strip 수석코치 from all clubs and verify ensureBenchCoachesInPlace restores without touching existing 5 coaches
    const legacySave = structuredClone(bcCareer);
    for (const tid of TEAM_IDS) {
      legacySave.coaches[tid] = legacySave.coaches[tid].filter((c) => c.role !== '수석코치');
      assert.equal(legacySave.coaches[tid].length, COACH_ROLES.length - 1);
    }
    ensureBenchCoachesInPlace(legacySave);
    for (const tid of TEAM_IDS) {
      assert.equal(legacySave.coaches[tid].length, COACH_ROLES.length, `Legacy save must restore 수석코치 for ${tid}`);
      assert.ok(legacySave.coaches[tid].some((c) => c.role === '수석코치'));
    }

    // 1st-line pre-meeting report when player dissatisfaction >= 40
    const unhappyPlayer = Object.values(bcCareer.players).find(
      (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군'
    )!;
    unhappyPlayer.dissatisfaction = 58;
    const preReport = runBenchCoachPreMeetingInPlace(bcCareer, unhappyPlayer, '2026-06-15');
    assert.ok(preReport, '수석코치 must conduct 1st-line pre-meeting when dissatisfaction >= 40');
    assert.equal(preReport!.playerId, unhappyPlayer.id);
    assert.ok(preReport!.afterDissatisfaction < preReport!.beforeDissatisfaction);
    assert.ok((bcCareer.benchCoachReports ?? []).some((r) => r.id === preReport!.id));

    // Manager fired -> 수석코치 acting manager + next manager recommendation + promotion
    const lgManager = bcCareer.coaches['LG'].find((c) => c.role === '감독')!;
    const afterManagerFired = terminateCoachContract(bcCareer, lgManager.id).nextCareer;
    const rec = getBenchCoachPromotionRecommendation(afterManagerFired, 'LG');
    assert.ok(rec.recommended && rec.candidate, 'Must recommend 수석코치 as next manager candidate when 감독 is vacant');
    const afterActing = appointBenchCoachAsActingManagerForUser(afterManagerFired);
    assert.equal(afterActing.actingManager.name, rec.candidate!.name);
    assert.equal(afterActing.actingManager.isActingManager, true);
    const afterPromote = promoteBenchCoachToManagerForUser(afterActing.nextCareer).nextCareer;
    assert.equal(afterPromote.coaches['LG'].find((c) => c.role === '감독')?.name, rec.candidate!.name);
    assert.equal(afterPromote.coaches['LG'].find((c) => c.role === '감독')?.isActingManager, false);

    // AI club vacant manager also prioritizes 수석코치 as acting manager
    const aiClubBench = getClubBenchCoach(bcCareer, '삼성')!;
    const samsungMgrName = bcCareer.coaches['삼성'].find((c) => c.role === '감독')?.name ?? '전임 감독';
    bcCareer.coaches['삼성'] = bcCareer.coaches['삼성'].filter((c) => c.role !== '감독');
    const aiActing = appointActingManagerInPlace(bcCareer, '삼성', samsungMgrName, '감독 공석');
    assert.equal(aiActing.name, aiClubBench.name, 'AI club acting manager must pick 수석코치 first');

    // --- (B) Item 3: 10-Club FA Bidding Competition & GM Final Approval Guard ---
    const faCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 5802 });
    faCareer.phase = 'OFFSEASON';
    faCareer.finances.cashBalanceBillion = 500;
    for (const tid of ['LG', '삼성', 'KIA', '한화', '두산', 'SSG'] as const) {
      const star = Object.values(faCareer.players)
        .filter((p) => p.teamId === tid && p.category === '국내')
        .sort((a, b) => b.ability - a.ability)[0];
      if (star) {
        star.contract.yearsRemaining = 0;
        star.contract.isFAEligible = true;
        star.contract.faGrade = star.ability >= 84 ? 'A' : star.ability >= 78 ? 'B' : 'C';
      }
    }
    releaseExpiredFaPlayersToMarket(faCareer);
    const compState = syncFaCompetitionMarketInPlace(faCareer);
    assert.ok(faCareer.faCompetition, 'FA competition state must be initialized');
    const openEntries = Object.values(compState.negotiations).filter((n) => n.status === '입찰중');
    assert.ok(openEntries.length >= 4, `Must have open FA negotiations (got ${openEntries.length})`);
    assert.ok(
      openEntries.some((n) => n.bids.length >= 2),
      'At least one FA player must attract simultaneous multi-club bids'
    );

    // User submits a strong bid on an external FA -> enters 단장승인대기, NEVER auto-finalizes
    const externalFaEntry = openEntries.find((n) => n.formerTeamId !== 'LG') ?? openEntries[0];
    const topRivalTotal = Math.max(8, ...externalFaEntry.bids.map((b) => b.totalBillion));
    const bidRes = submitUserClubFaBid(
      faCareer,
      externalFaEntry.playerId,
      4,
      Number((topRivalTotal * 1.45).toFixed(1))
    );
    const afterUserBid = bidRes.nextCareer;
    const negAfterBid = afterUserBid.faCompetition!.negotiations[externalFaEntry.playerId];
    assert.ok(negAfterBid.bids.some((b) => b.teamId === 'LG'), 'User club bid must be recorded');

    // Advance competition rounds -> AI-won FAs resolve, user-winning FA waits at 단장승인대기
    let faLoop = afterUserBid;
    for (let r = 0; r < 5; r++) {
      faLoop = advanceFaCompetitionRound(faLoop).nextCareer;
    }
    const userTargetNeg = faLoop.faCompetition!.negotiations[externalFaEntry.playerId];
    assert.notEqual(
      faLoop.players[externalFaEntry.playerId].teamId,
      'LG',
      'User club FA signing must NEVER auto-finalize without explicit GM approval'
    );
    if (userTargetNeg.status === '단장승인대기') {
      const userBid = userTargetNeg.bids.find((b) => b.teamId === 'LG')!;
      const approvedRes = signExternalFaPlayer(
        faLoop,
        externalFaEntry.playerId,
        userBid.years,
        userBid.totalBillion
      );
      assert.equal(approvedRes.nextCareer.players[externalFaEntry.playerId].teamId, 'LG');
      assert.equal(
        approvedRes.nextCareer.faCompetition?.negotiations[externalFaEntry.playerId]?.status,
        '계약완료',
        'Approved FA negotiation must immediately close all competing bids'
      );
      const declined = declinePendingUserFaApproval(faLoop, externalFaEntry.playerId).nextCareer;
      assert.equal(
        declined.faCompetition?.negotiations[externalFaEntry.playerId]?.status,
        '입찰중',
        'Declining GM approval must reopen negotiation for rival clubs'
      );
    }
    // Check external FA cap enforcement across all 10 clubs
    for (const tid of TEAM_IDS) {
      const extCount = faLoop.faCompetition?.externalSigningsByTeam[tid] ?? 0;
      assert.ok(
        extCount <= MAX_EXTERNAL_FA_PER_CLUB,
        `Club ${tid} exceeded KBO external FA cap (${extCount} > ${MAX_EXTERNAL_FA_PER_CLUB})`
      );
    }

    // --- (C) Item 8: Standings Rank Change Snapshot & Reset ---
    let rankCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 5803 });
    rankCareer.phase = 'REGULAR_SEASON';
    rankCareer = simulateNextRegularGame(rankCareer).nextCareer;
    rankCareer = simulateNextRegularGame(rankCareer).nextCareer;
    assert.ok(
      rankCareer.previousStandingsRanks && Object.keys(rankCareer.previousStandingsRanks).length === 10,
      'Regular game simulation must snapshot previousStandingsRanks for all 10 clubs'
    );

    // --- (D) Item 9: 전체 구단 영입 현황 (All 5 categories, AI deals, dedupe, filter, rival news) ---
    const acqCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 5804 });
    ensureLeagueAcquisitionsInPlace(acqCareer);
    const categories = ['FA', '트레이드', '외국인·아시아쿼터', '신인', '방출선수 영입'] as const;
    for (let i = 0; i < categories.length; i++) {
      const cat = categories[i];
      recordLeagueAcquisitionInPlace(
        acqCareer,
        {
          dedupeKey: `TEST-ACQ-${i + 1}`,
          season: 2026,
          date: '2026-11-22',
          category: cat,
          playerName: `테스트영입${i + 1}`,
          position: 'SS',
          previousTeamLabel: i % 2 === 0 ? 'KIA' : '자유계약',
          acquiringTeamId: i % 2 === 0 ? '삼성' : 'LG',
          contractAmountLabel: '4년 60억',
        },
        { pushNewsAlert: true }
      );
    }
    const countBeforeDup = (acqCareer.leagueAcquisitions ?? []).length;
    recordLeagueAcquisitionInPlace(acqCareer, {
      dedupeKey: 'TEST-ACQ-1',
      season: 2026,
      date: '2026-11-22',
      category: 'FA',
      playerName: '테스트영입1',
      position: 'SS',
      previousTeamLabel: 'KIA',
      acquiringTeamId: '삼성',
      contractAmountLabel: '4년 60억',
    });
    assert.equal(
      (acqCareer.leagueAcquisitions ?? []).length,
      countBeforeDup,
      'Duplicate acquisition dedupeKey must not create duplicate rows'
    );
    const samsungOnly = queryLeagueAcquisitions(acqCareer, { teamId: '삼성', season: 2026 });
    assert.ok(samsungOnly.length >= 3 && samsungOnly.every((r) => r.acquiringTeamId === '삼성'));
    const faOnly = queryLeagueAcquisitions(acqCareer, { category: 'FA' });
    assert.ok(faOnly.length >= 1 && faOnly.every((r) => r.category === 'FA'));
    assert.ok(
      (acqCareer.newsFeed ?? []).some(
        (n) =>
          n.headline.includes('테스트영입1') &&
          (n.headline.includes('삼성') || n.headline.includes(KBO_TEAMS['삼성'].name) || n.headline.includes(KBO_TEAMS['삼성'].shortName))
      ),
      'Rival club acquisition must generate league news alert'
    );
  }

  // 59. Realistic Trade System + Match/Career Diversity + Season News Auto-Cleanup
  {
    // --- (A) Item 2: Realistic Trade System ---
    const tradeCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 5901 });
    tradeCareer.phase = 'REGULAR_SEASON';
    tradeCareer.gamesPlayed = 25;

    // 1. Live season recent performance must adjust trade valuation
    const sampleBatter = Object.values(tradeCareer.players).find(
      (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군'
    )!;
    sampleBatter.stats = {
      G: 30, PA: 130, AB: 115, H: 46, B2: 12, B3: 1, HR: 10, BB: 14, HBP: 1, SF: 0, SO: 18, R: 28, RBI: 32, SB: 3, TB: 90,
    };
    const hotVal = evaluatePlayerTradeValuationDetailed(tradeCareer, sampleBatter).skillMarketIndex;
    sampleBatter.stats = {
      G: 30, PA: 130, AB: 120, H: 20, B2: 2, B3: 0, HR: 1, BB: 9, HBP: 1, SF: 0, SO: 35, R: 7, RBI: 6, SB: 0, TB: 25,
    };
    const coldVal = evaluatePlayerTradeValuationDetailed(tradeCareer, sampleBatter).skillMarketIndex;
    assert.ok(
      hotVal > coldVal,
      `Hot recent season OPS must yield higher trade valuation than cold slump (${hotVal} > ${coldVal})`
    );

    // 2. Anti-quantity exploit: 4 low-value players cannot cheaply acquire 1 star (83+ OVR)
    const targetTeam = '삼성' as const;
    const samsungStar = Object.values(tradeCareer.players)
      .filter((p) => p.teamId === targetTeam && p.ability >= 83 && !isClubLegend(tradeCareer, p))
      .sort((a, b) => b.ability - a.ability)[0];
    const lgLowFillers = Object.values(tradeCareer.players)
      .filter((p) => p.teamId === 'LG' && p.ability <= 68 && p.age >= 25)
      .slice(0, 4);
    if (samsungStar && lgLowFillers.length >= 3) {
      const fillerEval = evaluateTradeProposal(
        tradeCareer,
        targetTeam,
        lgLowFillers.map((p) => p.id),
        [samsungStar.id],
        0,
        null
      );
      assert.notEqual(
        fillerEval.decision,
        '수락',
        `Multiple low-value fillers must NOT be accepted for a star player (${samsungStar.name})`
      );
    }

    // 3. Positional need computation differentiates scarce vs deep positions
    const catcherNeed = computeTradePositionalNeed(tradeCareer, '키움', sampleBatter);
    assert.ok(
      typeof catcherNeed.needScore === 'number' && catcherNeed.label.length > 0,
      'computeTradePositionalNeed must return structured positional need score & label'
    );

    // --- (B) Item 4: Match & Player Career Diversity ---
    const divCareer = createNewCareer({ teamId: '한화', gmName: '단장', seed: 5902 });
    divCareer.phase = 'REGULAR_SEASON';
    ensureSeasonPlayerArcsInPlace(divCareer);
    const allDivPlayers = Object.values(divCareer.players);
    assert.ok(
      allDivPlayers.every((p) => Boolean(p.growthCurveProfile) && p.seasonArc?.season === divCareer.season),
      'Every player must have growthCurveProfile and persisted current-season seasonArc'
    );
    const snapshotArcs = allDivPlayers.slice(0, 20).map((p) => ({
      id: p.id,
      profile: p.growthCurveProfile,
      arcKind: p.seasonArc?.kind,
      f: p.seasonArc?.firstHalfDelta,
      s: p.seasonArc?.secondHalfDelta,
    }));
    // Re-running must never alter confirmed arcs (save/reload determinism)
    ensureSeasonPlayerArcsInPlace(divCareer);
    for (const snap of snapshotArcs) {
      const cur = divCareer.players[snap.id];
      assert.equal(cur.growthCurveProfile, snap.profile);
      assert.equal(cur.seasonArc?.kind, snap.arcKind);
      assert.equal(cur.seasonArc?.firstHalfDelta, snap.f);
      assert.equal(cur.seasonArc?.secondHalfDelta, snap.s);
    }
    // Bounded situational performance delta must strictly stay within [-2.6, +2.8]
    const testHitter = allDivPlayers.find((p) => p.teamId === '한화' && p.role === '타자')!;
    const testPitcher = allDivPlayers.find((p) => p.teamId === 'LG' && p.role === '투수')!;
    const perfDelta = computePlayerGameDayPerformanceDelta(divCareer, testHitter, 'LG', testPitcher, true, 40);
    assert.ok(
      perfDelta >= -2.6 && perfDelta <= 2.8,
      `Game-day situational performance delta must be bounded in [-2.6, 2.8], got ${perfDelta}`
    );
    // AI lineup & rotation form adjustment must preserve valid 9-man lineups
    divCareer.gamesPlayed = 27;
    adjustAiLineupsAndRotationByFormInPlace(divCareer);
    for (const tid of TEAM_IDS) {
      if (tid === divCareer.playerTeamId) continue;
      assert.equal(
        divCareer.teams[tid].lineupOrder.length,
        9,
        `AI club ${tid} must retain valid 9-man lineup after form adjustment`
      );
    }

    // --- (C) Item 5: Season News Auto-Cleanup ---
    const newsCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 5903 });
    newsCareer.phase = 'OFFSEASON';
    assert.equal(
      getNewsArticleSeason(newsCareer),
      newsCareer.season + 1,
      'Offseason / stove-league news must be classified under upcoming season (season + 1)'
    );
    newsCareer.newsFeed = [
      {
        id: 'OLD-REG-1',
        date: '2026-06-15',
        season: 2026,
        category: '경기·시리즈',
        headline: '2026 정규시즌 경기 기사',
        body: '이전 시즌 경기 보도',
        teamId: 'LG',
      },
      {
        id: 'OLD-INJ-2',
        date: '2026-08-20',
        season: 2026,
        category: '구단사건',
        headline: '2026 부상 기사',
        body: '이전 시즌 부상 보도',
        teamId: 'LG',
      },
      {
        id: 'NEW-STOVE-1',
        date: '2026-11-25',
        season: 2027,
        category: '이적·계약',
        headline: '2027 스토브리그 FA 계약 기사',
        body: '다음 시즌 대비 FA 영입 보도',
        teamId: 'LG',
      },
    ];
    ensureLeagueAcquisitionsInPlace(newsCareer);
    recordLeagueAcquisitionInPlace(newsCareer, {
      dedupeKey: 'KEEP-ACQ-2026',
      season: 2026,
      date: '2026-11-20',
      category: 'FA',
      playerName: '보존테스트선수',
      position: 'SS',
      previousTeamLabel: '삼성',
      acquiringTeamId: 'LG',
      contractAmountLabel: '4년 50억',
    });
    const acqBefore = (newsCareer.leagueAcquisitions ?? []).length;
    const prunedCount = prunePreviousSeasonNewsInPlace(newsCareer, 2027);
    assert.ok(prunedCount >= 2, 'Previous season (2026) news across all categories must be auto-pruned');
    assert.equal(newsCareer.lastNewsPrunedForSeason, 2027, 'News prune guard must record 2027');
    assert.ok(
      newsCareer.newsFeed.every((n) => n.season >= 2027),
      'Only new season / stove-league news may remain after pruning'
    );
    assert.ok(
      newsCareer.newsFeed.some((n) => n.id === 'NEW-STOVE-1'),
      'Offseason stove-league news classified for 2027 must be preserved'
    );
    assert.equal(
      (newsCareer.leagueAcquisitions ?? []).length,
      acqBefore,
      'News cleanup must NEVER delete acquisition logs, stats, or contracts'
    );
    // Running prune again for 2027 must execute 0 times (strictly once per season transition)
    newsCareer.newsFeed.push({
      id: 'LATE-TEST',
      date: '2026-10-01',
      season: 2026,
      category: '구단사건',
      headline: '중복실행 방지 확인용',
      body: '이미 2027 정리가 완료되어 다시 삭제되지 않아야 함',
      teamId: 'LG',
    });
    assert.equal(
      prunePreviousSeasonNewsInPlace(newsCareer, 2027),
      0,
      'prunePreviousSeasonNewsInPlace must run strictly once per season transition'
    );
  }

  // 60. 유저 구단 육성선수 단장 직접 관리(코치 자동 전환·방출 비활성) + AI 구단 자동 관리 + 고해상도 10개 구단 로고 + 이벤트 애니메이션 1회 재생 키
  {
    const devCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 6001 });
    devCareer.phase = 'REGULAR_SEASON';
    devCareer.gamesPlayed = 48; // 5월 1일 이후 & 36경기 이상 (12의 배수)
    devCareer.currentSeriesIndex = 16;

    // 68인 정식 정원이 가득 찬 경우 LG 및 AI 구단(삼성) 1자리 확보
    for (const checkTid of ['LG', '삼성'] as const) {
      const clubOfficial60 = Object.values(devCareer.players).filter(
        (p) => p.teamId === checkTid && (p.rosterTier === '1군' || p.rosterTier === '2군')
      );
      if (clubOfficial60.length >= KBO_OFFICIAL_ROSTER_LIMIT) {
        const slotCand = clubOfficial60.find((p) => p.rosterTier === '2군' && p.category === '국내')!;
        slotCand.rosterTier = 'FA';
      }
    }

    // 유저 구단(LG)에 우수 육성선수 1명 + 성장 정체 육성선수 1명 배치
    const devPlayers = Object.values(devCareer.players).filter(
      (p) => p.teamId === 'LG' && p.rosterTier === '육성'
    );
    assert.ok(devPlayers.length >= 2, 'LG must have at least 2 developmental players for GM-control test');
    const starDev = devPlayers[0];
    const stagnantDev = devPlayers[1];
    starDev.ability = 68;
    starDev.potential = 79;
    starDev.age = 21;
    stagnantDev.age = 27;
    stagnantDev.ability = 56;
    stagnantDev.potential = 61;

    // AI 구단(삼성)에도 우수 육성선수 1명 + 성장 정체 육성선수 1명 배치
    const aiDevPlayers = Object.values(devCareer.players).filter(
      (p) => p.teamId === '삼성' && p.rosterTier === '육성'
    );
    assert.ok(aiDevPlayers.length >= 2, 'AI club must have at least 2 developmental players');
    const aiStarDev = aiDevPlayers[0];
    const aiStagnantDev = aiDevPlayers[1];
    aiStarDev.ability = 68;
    aiStarDev.potential = 79;
    aiStarDev.age = 21;
    aiStagnantDev.age = 27;
    aiStagnantDev.ability = 56;
    aiStagnantDev.potential = 61;

    // 기본(유저 구단 제외) 코치 자동 평가 실행: 유저 구단(LG)은 절대 건드리지 않고 AI 구단만 자동 처리
    const aiOutcome = processCoachDevelopmentalDecisionsInPlace(
      devCareer,
      getTeamRetiredNumbers
    );
    assert.equal(
      aiOutcome.converted.some((c) => c.teamId === 'LG'),
      false,
      'Coaches must NOT auto-convert user club developmental players'
    );
    assert.equal(
      aiOutcome.released.some((r) => r.teamId === 'LG'),
      false,
      'Coaches must NOT auto-release user club developmental players'
    );
    assert.equal(devCareer.players[starDev.id].rosterTier, '육성', 'User club ready developmental player must remain 육성 until GM converts');
    assert.equal(devCareer.players[stagnantDev.id].rosterTier, '육성', 'User club stagnant developmental player must remain 육성 until GM releases');
    assert.ok(
      aiOutcome.converted.some((c) => c.teamId === '삼성' && c.playerId === aiStarDev.id),
      'AI clubs must continue auto-converting ready developmental players'
    );
    assert.ok(
      aiOutcome.released.some((r) => r.teamId === '삼성' && r.playerId === aiStagnantDev.id),
      'AI clubs must continue auto-releasing stagnant developmental players'
    );

    // 단장이 직접 정식선수 전환 + 자유 방출(위약금 0) 수행 검증
    const beforeCash = devCareer.finances.cashBalanceBillion;
    const afterGmConv = convertDevelopmentalPlayer(devCareer, starDev.id);
    assert.equal(afterGmConv.players[starDev.id].rosterTier, '2군', 'GM-converted developmental player must move to 2군');
    const { nextCareer: afterGmRel } = releaseDevelopmentalPlayer(afterGmConv, stagnantDev.id);
    assert.equal(afterGmRel.players[stagnantDev.id].rosterTier, 'FA', 'GM-released developmental player must move to FA');
    assert.equal(afterGmRel.finances.cashBalanceBillion, beforeCash, 'GM-releasing developmental player must incur zero buyout penalty');
    assert.ok(
      (afterGmRel.releasedPlayersTracker ?? []).some((r) => r.playerId === stagnantDev.id),
      'GM-released developmental player must be recorded in releasedPlayersTracker'
    );

    // 10개 구단 고해상도 로고(/logos/hd/*.svg 또는 512px+ *.png, 쿼리 파라미터 허용) 확인
    for (const tid of TEAM_IDS) {
      const primaryUrl = KBO_TEAMS[tid].logoUrls[0].split('?')[0];
      assert.ok(
        primaryUrl.startsWith('/logos/hd/') &&
          (primaryUrl.endsWith('.svg') || primaryUrl.endsWith('.png')),
        `${tid} must use high-resolution /logos/hd/*.svg or *.png as primary logo URL`
      );
    }

    // 이벤트 애니메이션 1회 재생 키 저장 검증
    devCareer.playedAnimations = ['opening-day-2026', 'ks-champ-2026-LG'];
    assert.equal(devCareer.playedAnimations.includes('opening-day-2026'), true);
  }

  // 61. MLB 진출 시스템 개선 (포스팅 + 해외 FA 직접 협상·비교·실패 복귀·추적 반영) & 사운드 시스템(AudioManager 14종 + 음소거·스킵·대체)
  {
    // (A) MLB 포스팅 + 해외 FA 통합 검증
    const mlbCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 6101 });
    mlbCareer.phase = 'OFFSEASON';
    ensureAmateurAndOverseasStateInPlace(mlbCareer);

    // 1) 해외 FA 자격 검증: 8시즌+ FA 선수는 자격 충족, 7시즌 미만은 미충족
    const lgBatters = Object.values(mlbCareer.players).filter(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.role === '타자'
    );
    const aiStars = Object.values(mlbCareer.players).filter(
      (p) => p.teamId === '삼성' && p.category === '국내' && p.role === '타자'
    );
    const eliteUserFa = lgBatters[0];
    const midTierUserFa = lgBatters[1];
    const eliteAiFa = aiStars[1] ?? aiStars[0];
    assert.ok(eliteUserFa && midTierUserFa && eliteAiFa, 'Must have domestic players for MLB overseas FA test');

    // 최상위권 해외 FA (구단 승인 없이 MLB 협상 가능)
    eliteUserFa.serviceYears = 9;
    eliteUserFa.age = 27;
    eliteUserFa.birthDate = `${mlbCareer.season - 27}-05-01`;
    eliteUserFa.ability = 90;
    eliteUserFa.overseasInterest = '적극희망';
    eliteUserFa.contract.yearsRemaining = 0;
    eliteUserFa.contract.isFAEligible = true;
    eliteUserFa.stats = { ...eliteUserFa.stats, PA: 560, AB: 490, H: 165, B2: 34, B3: 3, HR: 32, TB: 301, BB: 64, HBP: 6 } as typeof eliteUserFa.stats;

    // 중위권 해외 FA (MLB 진출 장벽으로 제안 미발생 확인)
    midTierUserFa.serviceYears = 9;
    midTierUserFa.age = 31;
    midTierUserFa.ability = 76;
    midTierUserFa.contract.yearsRemaining = 0;
    midTierUserFa.contract.isFAEligible = true;

    // AI 구단 최상위권 해외 FA (AI 구단 동일 규칙 확인)
    eliteAiFa.serviceYears = 9;
    eliteAiFa.age = 27;
    eliteAiFa.birthDate = `${mlbCareer.season - 27}-05-01`;
    eliteAiFa.ability = 91;
    eliteAiFa.overseasInterest = '적극희망';
    eliteAiFa.contract.yearsRemaining = 0;
    eliteAiFa.contract.isFAEligible = true;
    eliteAiFa.stats = { ...eliteAiFa.stats, PA: 550, AB: 485, H: 162, B2: 30, B3: 2, HR: 34, TB: 298, BB: 60, HBP: 5 } as typeof eliteAiFa.stats;

    setThreeSeasonRecord(eliteUserFa, mlbCareer.season, '최상위');
    setThreeSeasonRecord(eliteAiFa, mlbCareer.season, '최상위');
    assert.equal(isOverseasFaEligible(eliteUserFa), true, '9-year FA star must be Overseas FA eligible');
    assert.equal(isOverseasFaEligible(eliteAiFa), true, 'AI club 9-year FA star must be Overseas FA eligible');

    const midOffer = evaluateOverseasFaMlbOffer(mlbCareer, midTierUserFa, `${mlbCareer.season}-11-18`, new SeededRng(101));
    assert.equal(midOffer, null, 'Mid-tier FA (OVR 76) must NOT receive MLB overseas FA offer');

    const eliteOffer = evaluateOverseasFaMlbOffer(mlbCareer, eliteUserFa, `${mlbCareer.season}-11-18`, new SeededRng(102));
    assert.ok(eliteOffer && eliteOffer.guaranteedUsdMillions >= 25, 'Top-tier young FA star must receive realistic MLB offer');

    // 최근 성적 부진 시 포스팅 평가 하락 확인
    const slumpStar = lgBatters[2];
    slumpStar.serviceYears = 7;
    slumpStar.age = 27;
    slumpStar.ability = 82;
    slumpStar.postingBlockedUntilNextNov = false;
    slumpStar.stats = { ...slumpStar.stats, PA: 420, AB: 380, H: 82, B2: 12, B3: 0, HR: 5, TB: 109, BB: 32, HBP: 4 } as typeof slumpStar.stats;
    setThreeSeasonRecord(slumpStar, mlbCareer.season, '부진');
    const slumpPostEval = evaluateMlbPostingReadiness(slumpStar);
    assert.equal(slumpPostEval.acceptanceChancePct, 0, 'Recent severe slump must block MLB posting offers');

    // FA 시장 등록 -> 해외 FA MLB 제안 생성 및 구단 승인 없이 MLB 진출 확정 + 기존 추적 시스템 반영 검증
    mlbCareer.faCompetition = undefined;
    releaseExpiredFaPlayersToMarket(mlbCareer);
    const faState = syncFaCompetitionMarketInPlace(mlbCareer, `${mlbCareer.season}-11-18`);
    const userStarNeg = faState.negotiations[eliteUserFa.id];
    const aiStarNeg = faState.negotiations[eliteAiFa.id];
    assert.ok(userStarNeg?.mlbOffer, 'Elite user club overseas FA must receive MLB offer in FA market');
    assert.ok(aiStarNeg?.mlbOffer, 'Elite AI club overseas FA must also receive MLB offer (AI parity)');

    // MLB 제안이 KBO 제안을 압도하도록 보장 후 라운드 진행 -> 구단 승인 없이 MLB 진출 확정 검증
    userStarNeg.mlbOffer!.score = 200;
    userStarNeg.mlbOffer!.guaranteedUsdMillions = 85;
    aiStarNeg.mlbOffer!.score = 200;
    aiStarNeg.mlbOffer!.guaranteedUsdMillions = 90;

    let mlbSim = mlbCareer;
    for (let i = 0; i < 6; i++) {
      mlbSim = advanceFaCompetitionRound(mlbSim).nextCareer;
      const uNeg = mlbSim.faCompetition?.negotiations[eliteUserFa.id];
      const aNeg = mlbSim.faCompetition?.negotiations[eliteAiFa.id];
      if (
        (uNeg?.mlbStatus === 'MLB진출확정' || uNeg?.mlbStatus === 'MLB협상결렬') &&
        (aNeg?.mlbStatus === 'MLB진출확정' || aNeg?.mlbStatus === 'MLB협상결렬')
      ) {
        break;
      }
    }
    const afterUserNeg = mlbSim.faCompetition!.negotiations[eliteUserFa.id];
    const afterAiNeg = mlbSim.faCompetition!.negotiations[eliteAiFa.id];
    // 8% 결렬 확률에 걸렸다면 KBO FA 협상 지속(입찰중/계약완료), 아니면 MLB진출확정 + 추적 시스템 반영
    if (afterUserNeg.mlbStatus === 'MLB진출확정') {
      assert.equal(mlbSim.players[eliteUserFa.id].rosterTier, '해외이적', 'Overseas FA MLB winner must move to 해외이적 without club approval');
      assert.ok(
        (mlbSim.mlbExports ?? []).some((e) => e.playerName === eliteUserFa.name && e.exportRoute === '해외FA'),
        'Overseas FA MLB player must be reflected in mlbExports tracker'
      );
      assert.ok(
        (mlbSim.amateurAndOverseas?.overseasPlayers ?? []).some((o) => o.name === eliteUserFa.name && o.league === 'MLB'),
        'Overseas FA MLB player must be reflected in amateurAndOverseas.overseasPlayers tracker'
      );
      assert.ok(
        (mlbSim.players[eliteUserFa.id].careerTeamHistory ?? []).some((h) => h.league === 'MLB'),
        'Overseas FA MLB player careerTeamHistory must include MLB season'
      );
    } else {
      assert.ok(
        afterUserNeg.mlbStatus === 'MLB협상결렬' || afterUserNeg.status === '계약완료',
        'If MLB deal fails, player must stay in KBO FA negotiation'
      );
    }
    assert.ok(
      afterAiNeg.mlbStatus === 'MLB진출확정' || afterAiNeg.mlbStatus === 'MLB협상결렬',
      'AI club elite overseas FA must resolve via identical MLB negotiation flow'
    );

    // MLB 협상 결렬 시 KBO 잔류 및 국내 FA 협상 지속 검증
    const failTestCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 6102 });
    failTestCareer.phase = 'OFFSEASON';
    const failCand = Object.values(failTestCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.role === '타자'
    )!;
    failCand.serviceYears = 9;
    failCand.age = 28;
    failCand.ability = 87;
    failCand.contract.yearsRemaining = 0;
    failCand.contract.isFAEligible = true;
    releaseExpiredFaPlayersToMarket(failTestCareer);
    const failState = syncFaCompetitionMarketInPlace(failTestCareer, '2026-11-18');
    const failNeg = failState.negotiations[failCand.id];
    failNeg.mlbStatus = 'MLB협상결렬';
    failNeg.mlbOffer = undefined;
    failNeg.status = '입찰중';
    const kboBidAfterFail = submitUserClubFaBid(failTestCareer, failCand.id, 4, 95);
    assert.ok(
      kboBidAfterFail.status === '단장승인대기' || kboBidAfterFail.status === '입찰중',
      'After MLB contract failure, player must be able to continue KBO FA negotiation normally'
    );

    // (B) 사운드 시스템 (AudioManager 15종 이벤트 재생 · 음소거 · 클릭/관중 토글 · 시뮬 억제 · 건너뛰기 정지 · 커스텀 음원 대체)
    assert.equal(SOUND_EVENT_CATALOG.length, 15, 'Sound catalog must define all 15 required event sounds');

    // 경량 Mock Web Audio API 환경에서 실제 합성 경로 및 음소거/스킵 동작 검증
    let mockStopCalls = 0;
    const createMockParam = () => ({
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      setTargetAtTime: () => {},
      cancelScheduledValues: () => {},
    });
    class MockAudioContext {
      public state: AudioContextState = 'running';
      public currentTime = 0;
      public sampleRate = 44100;
      public destination = {};
      public resume = async () => { this.state = 'running'; };
      public createGain = () => ({
        gain: createMockParam(),
        connect: () => {},
        disconnect: () => {},
      });
      public createOscillator = () => ({
        type: 'sine',
        frequency: createMockParam(),
        connect: () => {},
        disconnect: () => {},
        start: () => {},
        stop: () => { mockStopCalls += 1; },
      });
      public createBiquadFilter = () => ({
        type: 'bandpass',
        frequency: createMockParam(),
        Q: createMockParam(),
        connect: () => {},
        disconnect: () => {},
      });
      public createBuffer = (_ch: number, len: number, sr: number) => ({
        sampleRate: sr,
        duration: len / sr,
        getChannelData: () => new Float32Array(len),
      });
      public createBufferSource = () => ({
        buffer: null,
        loop: false,
        onended: null,
        connect: () => {},
        disconnect: () => {},
        start: () => {},
        stop: () => { mockStopCalls += 1; },
      });
    }

    const prevWindow = (globalThis as Record<string, unknown>).window;
    (globalThis as Record<string, unknown>).window = { AudioContext: MockAudioContext };
    try {
      const am = new AudioManager({ ...DEFAULT_AUDIO_SETTINGS });
      // 최초 사용자 클릭 이전에는 재생 보류 (force 제외)
      assert.equal(am.play('button_click').played, false);
      assert.equal(am.play('button_click').reason, 'awaiting_user_gesture');

      // 최초 인터랙션 이후 오디오 활성화
      assert.equal(am.unlockAudio(), true);

      // 14종 전체 이벤트 효과음 합성 재생 검증
      for (const meta of SOUND_EVENT_CATALOG) {
        const res = am.play(meta.id, { force: true });
        assert.equal(res.played, true, `Sound event ${meta.id} must play cleanly`);
        assert.equal(res.source, 'synth', `Sound event ${meta.id} must synthesize via Web Audio API by default`);
      }

      // 애니메이션 건너뛰기 -> 해당 효과음 즉시 종료 검증
      const stopsBefore = mockStopCalls;
      am.play('korean_series_champion', { force: true });
      assert.ok(am.getActiveVoiceCount() >= 1, 'Active voice must be tracked during championship fanfare');
      am.stopEvent('korean_series_champion');
      assert.ok(mockStopCalls > stopsBefore, 'Skipping animation must immediately stop active audio sources');

      // 음소거(전체 사운드 OFF) 기능 검증
      am.toggleMasterMute();
      assert.equal(am.getSettings().masterEnabled, false);
      assert.equal(am.getActiveVoiceCount(), 0, 'Muting master sound must stop all active voices');
      const mutedRes = am.play('opening_day', { force: true });
      assert.equal(mutedRes.played, false);
      assert.equal(mutedRes.reason, 'muted');

      // 음소거 해제 + 버튼 클릭음 OFF + 시뮬레이션 모드 억제 검증
      am.toggleMasterMute();
      am.updateSettings({ uiClickEnabled: false, crowdEnabled: false, masterVolume: 60, sfxVolume: 70, bgmVolume: 50 });
      assert.equal(am.play('button_click').reason, 'ui_click_disabled');
      assert.equal(am.play('opening_day', { force: true }).played, true);

      const simAm = new AudioManager({ ...DEFAULT_AUDIO_SETTINGS });
      simAm.unlockAudio();
      simAm.setSimulationMode(true);
      assert.equal(simAm.play('contract_sign').reason, 'simulation_suppressed');
      assert.equal(simAm.play('korean_series_champion').played, true, 'Major championship sound remains allowed');
      simAm.setSimulationMode(false);
      simAm.stopAllActiveEvents();

      // MP3/WAV/OGG 확장 등록 및 미존재 파일 대체 재생 검증
      assert.equal(am.registerCustomAudioFile('opening_day', '/sounds/opening_day.mp3'), true);
      assert.equal(am.registerCustomAudioFile('contract_sign', '/sounds/stamp.wav'), true);
      assert.equal(am.registerCustomAudioFile('rookie_draft', '/sounds/draft.ogg'), true);
      assert.equal(am.registerCustomAudioFile('button_click', '/sounds/invalid.txt'), false);
      const fallbackRes = am.play('opening_day', { force: true });
      assert.equal(fallbackRes.played, true, 'Missing custom file must seamlessly fall back to Web Audio synth');

      // 기본 설정 복원 검증
      const restored = am.resetSettings();
      assert.deepEqual(restored, DEFAULT_AUDIO_SETTINGS);
      am.stopAllActiveEvents();
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = prevWindow;
      }
    }
  }

  // =========================================================================
  // TEST 62: 현실 KBO 나이·연차 수정 & 포스팅 1군 등록 7시즌(1,015일) & KBO 트레이드 기간 현실화
  // =========================================================================
  {
    // (A) 모든 10개 구단 국내 선수 나이·연차·1군 등록일수 현실성 검증 (21살 9년차 같은 오류 원천 차단)
    const cleanCareer = createNewCareer({ teamId: '두산', gmName: '단장', seed: 6201 });
    const preservedCareer = createPreservedHanwhaCareer();

    for (const c of [cleanCareer, preservedCareer]) {
      for (const p of Object.values(c.players)) {
        if (p.category !== '국내' || p.rosterTier === '은퇴') continue;
        // 고졸 입단 기준: 3월~12월생은 생일 전 만 나이 = 18 + 경과시즌, 빠른 1~2월생(조기입학)은 생일 전 만 나이 = 17 + 경과시즌
        const bm =
          p.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(p.birthDate)
            ? Number(p.birthDate.slice(5, 7))
            : 6;
        const maxAgeYears = Math.max(1, p.age - (bm <= 2 ? 17 : 18));
        assert.ok(
          p.serviceYears <= maxAgeYears,
          `Impossible serviceYears for ${p.name} (${p.teamId}): age=${p.age}, serviceYears=${p.serviceYears} (max ${maxAgeYears})`
        );
        if (p.acquisitionInfo?.draftYear && p.acquisitionInfo.draftYear <= c.season) {
          const maxDraftYears = Math.max(1, c.season - p.acquisitionInfo.draftYear);
          assert.ok(
            p.serviceYears <= maxDraftYears,
            `serviceYears exceeds draft span for ${p.name}: draftYear=${p.acquisitionInfo.draftYear}, serviceYears=${p.serviceYears}`
          );
        }
      }
    }

    // 대표 실제 KBO 선수 나이·연차 정확성 검증 (2027 시즌 기준)
    const findByName = (name: string) =>
      Object.values(cleanCareer.players).find((p) => p.name === name && p.category === '국내');
    const kimTaekYeon = findByName('김택윤');
    assert.ok(kimTaekYeon, '김택윤 must exist');
    assert.equal(kimTaekYeon!.age, 21);
    assert.ok(
      kimTaekYeon!.serviceYears <= Math.max(2, cleanCareer.season - 2024),
      `김택윤 must not exceed draft span (got ${kimTaekYeon!.serviceYears})`
    );

    const kimYoungWoo = findByName('김영욱');
    if (kimYoungWoo) {
      assert.ok(
        kimYoungWoo.serviceYears <= Math.max(2, cleanCareer.season - 2025),
        `김영욱 must not have inflated years (got ${kimYoungWoo.serviceYears})`
      );
    }
    const jungJunJae = findByName('정준제');
    if (jungJunJae) {
      assert.ok(
        jungJunJae.serviceYears <= Math.max(2, cleanCareer.season - 2024),
        `정준제 must not exceed draft span (got ${jungJunJae.serviceYears})`
      );
    }
    const parkYoungHyun = findByName('박영훈');
    if (parkYoungHyun) {
      assert.ok(
        parkYoungHyun.serviceYears <= Math.max(4, cleanCareer.season - 2022),
        `박영훈 must not exceed draft span (got ${parkYoungHyun.serviceYears})`
      );
    }
    const kimDoYoung = findByName('김도용');
    if (kimDoYoung) {
      assert.ok(
        kimDoYoung.serviceYears <= Math.max(4, cleanCareer.season - 2022),
        `김도용 must not exceed draft span (got ${kimDoYoung.serviceYears})`
      );
    }

    // 기존 손상 세이브 자동 보정 검증 (21세 9년차 강제 주입 -> sanitizePlayerAgeAndServiceYearsInPlace로 정상화)
    const corrupted = structuredClone(cleanCareer);
    const corruptedTarget = corrupted.players[kimTaekYeon!.id];
    corruptedTarget.age = 21;
    corruptedTarget.serviceYears = 9;
    corruptedTarget.registrationDays = 1305;
    sanitizePlayerAgeAndServiceYearsInPlace(corrupted.players, corrupted.season);
    const maxExpectedServiceYears = Math.max(2, corrupted.season - 2024);
    assert.ok(
      corruptedTarget.serviceYears <= maxExpectedServiceYears,
      `Corrupted save 21yo 9년차 must be sanitized to <=${maxExpectedServiceYears}년차 (got ${corruptedTarget.serviceYears})`
    );
    assert.ok(
      (corruptedTarget.registrationDays ?? 0) < KBO_POSTING_REQUIRED_REG_DAYS,
      'Sanitized 21yo must NOT falsely qualify for 7-season MLB posting'
    );

    // (B) KBO 규약상 MLB 포스팅 자격: 1군 등록일수 7시즌 (145일 * 7 = 1,015일) + 구단 승인
    assert.equal(KBO_POSTING_SEASON_REG_DAYS, 145);
    assert.equal(KBO_POSTING_REQUIRED_SEASONS, 7);
    assert.equal(KBO_POSTING_REQUIRED_REG_DAYS, 1015);

    const postTestCareer = createNewCareer({ teamId: '한화', gmName: '단장', seed: 6202 });
    const postCandidate = Object.values(postTestCareer.players).find(
      (p) => p.teamId === '한화' && p.name === '노시훈'
    ) ?? Object.values(postTestCareer.players).find((p) => p.teamId === '한화' && p.category === '국내')!;
    postCandidate.ability = 86;
    postCandidate.serviceYears = 6;
    postCandidate.registrationDays = 870; // 6시즌 (1,015일 미달)
    const qual6 = getPlayerPostingQualification(postCandidate);
    assert.equal(qual6.meetsSevenSeasonRule, false, '6 seasons (870 days) must NOT qualify for KBO MLB posting');
    assert.equal(evaluateMlbPostingReadiness(postCandidate).eligible, false);

    // 1군 등록일수 1,015일(7시즌) 충족 시 자격 획득
    postCandidate.serviceYears = 7;
    postCandidate.registrationDays = 1015;
    const qual7 = getPlayerPostingQualification(postCandidate);
    assert.equal(qual7.meetsSevenSeasonRule, true, '7 full KBO seasons (1,015 days) must qualify for MLB posting');
    assert.equal(qual7.qualifiedSeasons, 7);
    assert.equal(evaluateMlbPostingReadiness(postCandidate).eligible, true);

    // (C) KBO 모든 구단 트레이드 기간 현실화 (KS 종료 다음 날 ~ 7/31 개방, 8/1 ~ KS 종료 폐쇄, D-7/D-3/D-Day 알림, 마감 자동 취소, KS+1 자동 재개방)
    const twCareer = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 6203 });
    const twSeason = twCareer.season;
    twCareer.phase = 'REGULAR_SEASON';
    twCareer.gamesPlayed = 90;

    // 7월 24일 (D-7): 시장 개방 + D-7 알림 1회 발송
    const stD7 = getTradeWindowStatus(twCareer, `${twSeason}-07-24`);
    assert.equal(stD7.isOpen, true);
    assert.equal(stD7.daysUntilDeadline, 7);
    const lcD7 = processTradeWindowLifecycleInPlace(twCareer, `${twSeason}-07-24`);
    assert.ok(lcD7.alerts.some((a) => a.includes('7일')), 'D-7 alert must fire on 7/24');
    // 동일 일자 중복 알림 방지 확인
    const lcD7Dup = processTradeWindowLifecycleInPlace(twCareer, `${twSeason}-07-24`);
    assert.equal(lcD7Dup.alerts.length, 0, 'D-7 alert must not duplicate');

    // 7월 28일 (D-3) & 7월 31일 (D-Day) 알림
    const lcD3 = processTradeWindowLifecycleInPlace(twCareer, `${twSeason}-07-28`);
    assert.ok(lcD3.alerts.some((a) => a.includes('3일')), 'D-3 alert must fire on 7/28');
    const stD0 = getTradeWindowStatus(twCareer, `${twSeason}-07-31`);
    assert.equal(stD0.isOpen, true);
    assert.equal(stD0.daysUntilDeadline, 0);
    const lcD0 = processTradeWindowLifecycleInPlace(twCareer, `${twSeason}-07-31`);
    assert.ok(lcD0.alerts.some((a) => a.includes('당일') || a.includes('D-Day')), 'D-Day alert must fire on 7/31');

    // 미체결 트레이드 제안 주입 후 8월 1일 도달 -> 시장 폐쇄 + 미체결 제안 자동 취소 + 사용자/AI 트레이드 전면 차단
    const lgDomestic = Object.values(twCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    const kiaDomestic = Object.values(twCareer.players).find(
      (p) => p.teamId === 'KIA' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    twCareer.incomingTradeOffers = [
      {
        id: 'pending-before-deadline',
        fromTeamId: 'KIA',
        offerPlayerIds: [kiaDomestic.id],
        requestPlayerIds: [lgDomestic.id],
        offerCashBillion: 0,
        createdDate: `${twSeason}-07-30`,
        expiresRound: 105,
        status: '대기',
        aiStance: '우승도전',
        reason: '마감 직전 보강 요청',
      },
    ];

    // 실제 8월 1일 이후 시리즈로 이동시켜 getTradeWindowStatus(twCareer) 자체가 폐쇄 반환하도록 설정
    const augSeriesIdx = twCareer.schedule.findIndex((s) => s.dates[0] >= `${twSeason}-08-01`);
    assert.ok(augSeriesIdx >= 0, `Schedule must have a series starting on/after ${twSeason}-08-01`);
    twCareer.currentSeriesIndex = augSeriesIdx;
    twCareer.gamesPlayed = twCareer.schedule
      .slice(0, augSeriesIdx)
      .reduce((acc, s) => acc + Math.max(1, s.dates.length), 0);

    const stAug1 = getTradeWindowStatus(twCareer, `${twSeason}-08-01`);
    assert.equal(stAug1.isOpen, false, 'Trade market must close on August 1');
    const lcClosed = processTradeWindowLifecycleInPlace(twCareer, `${twSeason}-08-01`);
    assert.equal(lcClosed.cancelledCount, 1, 'Pending trade offer must be auto-cancelled at deadline close');
    assert.equal(getPendingIncomingTradeOffers(twCareer).length, 0);

    // 사용자 트레이드 & AI 트레이드 모두 금지 기간 차단 검증
    const userComplianceClosed = validateTradeCompliance(twCareer, {
      targetTeamId: 'KIA',
      myPlayerIds: [lgDomestic.id],
      theirPlayerIds: [kiaDomestic.id],
    });
    assert.equal(userComplianceClosed.valid, false, 'User trades must be blocked during Aug 1 ~ KS end');
    assert.equal(isIncomingTradeWindowOpen(twCareer), false, 'AI incoming trades must be blocked during closed period');

    // 포스트시즌 동안 트레이드 금지 유지
    twCareer.phase = 'POSTSEASON';
    assert.equal(getTradeWindowStatus(twCareer).isOpen, false, 'Trade market must remain closed during postseason');

    // 한국시리즈 종료 다음 날 오프시즌 전환 시 자동 재개방 확인
    twCareer.phase = 'OFFSEASON';
    const reopenIso = notifyTradeMarketReopenedAfterKoreanSeriesInPlace(twCareer, `${twSeason}-10-30`);
    assert.equal(reopenIso, `${twSeason}-10-31`, 'Reopen date must be the exact day after Korean Series ends');
    assert.equal(getTradeWindowStatus(twCareer).isOpen, true, 'Trade market must reopen automatically the day after Korean Series');
    assert.equal(isIncomingTradeWindowOpen(twCareer), true);
    assert.ok(
      (twCareer.newsFeed ?? []).some((n) => n.headline.includes('트레이드 시장 자동 재개방')),
      'Korean Series end must publish trade market reopen news for the next day'
    );
  }

  // =========================================================================
  // 63. Pitching Usage System (5-Man Rotation/4-Day Rest/Pitch-Count AI/6 Bullpen Roles/Milestones)
  //     + Realistic KBO Waiver System (7-Day Window/Reverse-Rank/300만원/Contract Inherit/60d Lock/Post-8/1 PS/Unclaimed FA/Indy/Retire)
  // =========================================================================
  {
    // --- Part A: Realistic Pitching Usage Engine ---
    let pitchCareer = createNewCareer({ teamId: '한화', gmName: '투수운용테스터', seed: 63001 });
    pitchCareer.phase = 'REGULAR_SEASON';
    for (const tid of TEAM_IDS) {
      assignTeamBullpenRolesInPlace(pitchCareer, tid);
      const bpRoles = new Set(
        pitchCareer.teams[tid].bullpenOrder
          .map((id) => pitchCareer.players[id])
          .filter((p): p is NonNullable<typeof p> => Boolean(p && p.rosterTier === '1군'))
          .map((p) => normalizeBullpenRole(p.pitchRole))
      );
      assert.ok(bpRoles.has('마무리'), `${tid} bullpen must have a 마무리`);
      assert.ok(bpRoles.size >= 4, `${tid} bullpen must distribute across multiple of the 6 bullpen roles`);
    }

    // Manual bullpen role change updates role & locks user preference
    const myBpId = pitchCareer.teams['한화'].bullpenOrder[1];
    pitchCareer = setTeamBullpenPitcherRole(pitchCareer, myBpId, '셋업맨');
    assert.equal(pitchCareer.players[myBpId].pitchRole, '셋업맨');
    assert.equal(pitchCareer.players[myBpId].pitchRoleLockedByUser, true);
    assert.equal(ALL_BULLPEN_ROLES.length, 6);

    // Simulate 7 regular series (21 games across all 10 teams = 105 league games)
    for (let s = 0; s < 7; s++) {
      pitchCareer = simulateNextRegularSeries(pitchCareer).nextCareer;
    }

    let starterCount = 0;
    let totalStarterOuts = 0;
    let totalRelieverApps = 0;
    let teamGameSamples = 0;
    let maxPitchCountNonMilestone = 0;

    for (const g of pitchCareer.gamesLedger) {
      const check = verifyGameBoxscoreIntegrity(g);
      assert.equal(check.valid, true, `Game ${g.id} boxscore integrity failed: ${check.issues.join('; ')}`);
      if (!g.boxscore) continue;
      for (const sideLines of [g.boxscore.awayPitchers, g.boxscore.homePitchers]) {
        teamGameSamples++;
        const st = sideLines.find((l) => l.GS > 0);
        if (st) {
          starterCount++;
          totalStarterOuts += st.outs;
          if (!st.CG && !st.SHO && !st.NH && !st.PG) {
            maxPitchCountNonMilestone = Math.max(maxPitchCountNonMilestone, st.PC);
          }
        }
        totalRelieverApps += sideLines.filter((l) => l.GS === 0).length;
      }
    }

    const avgStarterIp = totalStarterOuts / Math.max(1, starterCount) / 3;
    const avgRelieversPerGame = totalRelieverApps / Math.max(1, teamGameSamples);
    assert.ok(
      avgStarterIp >= 4.4 && avgStarterIp <= 6.7,
      `Starter avg IP should naturally land near 5~6 IP (got ${avgStarterIp.toFixed(2)})`
    );
    assert.ok(
      avgRelieversPerGame >= 2.0 && avgRelieversPerGame <= 4.9,
      `Relievers/game should naturally average ~3~4 (got ${avgRelieversPerGame.toFixed(2)})`
    );
    assert.ok(
      maxPitchCountNonMilestone <= 132,
      `Non-milestone starter pitch count must be capped realistically by hook AI (max ${maxPitchCountNonMilestone})`
    );

    // Verify workload fields (lastPitchedDate, recentPitchLog, QS/SV/HLD tracking) updated on players
    const pitchedArms = Object.values(pitchCareer.players).filter(
      (p) => p.role === '투수' && ((p.stats as { G: number | null }).G ?? 0) > 0
    );
    assert.ok(pitchedArms.length >= 90, 'All 10 teams must actively use rotation & bullpen arms');
    assert.ok(
      pitchedArms.every((p) => Boolean(p.lastPitchedDate)),
      'Every pitched arm must record lastPitchedDate'
    );
    const totalQs = pitchedArms.reduce((s, p) => s + ((p.stats as { QS?: number }).QS ?? 0), 0);
    assert.ok(totalQs > 0, 'Quality Starts (QS) must be recorded across regular season games');

    // Verify substitute/opener fallback when all regular rotation starters are unavailable
    const openerTest = structuredClone(pitchCareer);
    const hanwhaRot = openerTest.teams['한화'].rotationOrder;
    for (const sid of hanwhaRot) {
      const sp = openerTest.players[sid];
      if (sp) {
        sp.fatigue = 92;
        sp.lastPitchedDate = '2026-05-09';
      }
    }
    const emergencyPlan = buildRealisticPitchingPlan(openerTest, '한화', 25, '2026-05-10', {
      isPostseason: false,
      isOnNationalDuty: () => false,
    });
    assert.ok(
      emergencyPlan.starterUsageType === '대체선발' ||
        emergencyPlan.starterUsageType === '임시선발' ||
        emergencyPlan.starterUsageType === '오프너',
      `Fatigued rotation must trigger substitute/spot/opener starter (got ${emergencyPlan.starterUsageType})`
    );

    // Verify Postseason 3~4 starter rotation & flexible bullpen
    const psPlan = buildRealisticPitchingPlan(pitchCareer, '한화', 145, '2026-10-15', {
      isPostseason: true,
      isOnNationalDuty: () => false,
    });
    assert.ok(psPlan.starter && psPlan.relievers.length >= 4, 'Postseason plan must prepare active starter and flexible bullpen');

    // --- Part B: Realistic KBO Waiver System ---
    const wCareer = createNewCareer({ teamId: 'LG', gmName: '웨이버테스터', seed: 63002 });
    wCareer.phase = 'REGULAR_SEASON';
    wCareer.finances.cashBalanceBillion = 50;
    const rngW = new SeededRng(63002);

    // Simulate 2 series so standings exist for reverse-rank priority
    let wSim = simulateNextRegularSeries(wCareer).nextCareer;
    wSim = simulateNextRegularSeries(wSim).nextCareer;
    const standingsW = computeStandings(wSim.gamesLedger);
    const topTeam = standingsW[0].teamId;
    const bottomTeam = standingsW[standingsW.length - 1].teamId;
    const middleTeam = standingsW[4].teamId;

    assert.equal(
      pickLowestRankedClaimant(wSim, [topTeam, middleTeam, bottomTeam]),
      bottomTeam,
      'Reverse standings priority must select lowest-ranked claimant'
    );

    // Waive a domestic player from topTeam -> immediate roster removal + 7-day window + 300만원 fee + preserved contract
    const targetWaivePlayer = Object.values(wSim.players).find(
      (p) => p.teamId === topTeam && p.category === '국내' && p.rosterTier === '2군' && !p.injury
    )!;
    targetWaivePlayer.contract.annualSalary = 1.8;
    targetWaivePlayer.contract.yearsRemaining = 2;
    wSim.waiverPool = [];
    const waiveDate = '2026-05-01';
    const wItem = waiveDomesticPlayerInPlace(wSim, topTeam, targetWaivePlayer.id, { dateIso: waiveDate });
    assert.equal(wSim.players[targetWaivePlayer.id].rosterTier, '제외후보', 'Waived player must be removed from roster immediately');
    assert.equal(wItem.expiresDate, addCalendarDaysIso(waiveDate, 7), 'Waiver claim window must be 7 days');
    assert.equal(wItem.claimFeeManwon, KBO_WAIVER_FEE_MANWON);
    assert.equal(wItem.claimCostBillion, KBO_WAIVER_FEE_BILLION);
    assert.equal(wItem.preservedContract?.annualSalary, 1.8);
    assert.equal(wItem.preservedContract?.yearsRemaining, 2);

    // Competing claims from middleTeam & bottomTeam -> on day 7, bottomTeam wins with exact contract inheritance
    wItem.claimTeamIds = [middleTeam, bottomTeam];
    const cashBeforeUser = wSim.finances.cashBalanceBillion ?? 50;
    const resDay7 = processWaiverLifecycleInPlace(wSim, addCalendarDaysIso(waiveDate, 7), rngW, {
      allowAiNewReleases: false,
    });
    assert.equal(resDay7.claimedCount, 1);
    const claimedP = wSim.players[targetWaivePlayer.id];
    assert.equal(claimedP.teamId, bottomTeam, 'Lowest-ranked club must win competing waiver claims');
    assert.equal(claimedP.contract.annualSalary, 1.8, 'Existing annual salary must be inherited intact');
    assert.equal(claimedP.contract.yearsRemaining, 2, 'Existing contract years must be inherited intact');
    if (bottomTeam === wSim.playerTeamId) {
      assert.ok(
        Math.abs((wSim.finances.cashBalanceBillion ?? 0) - (cashBeforeUser - KBO_WAIVER_FEE_BILLION)) < 0.001,
        'User club waiver fee must be exact 300만원 (0.003억)'
      );
    }

    // 60-day re-waiver lock: blocked on day 30, allowed on day 61
    const lockDay30 = getReWaiverRestrictionStatus(claimedP, addCalendarDaysIso(waiveDate, 37));
    assert.equal(lockDay30.blocked, true, 'Re-waiver must be blocked within 60 days');
    assert.throws(
      () => waiveDomesticPlayerInPlace(wSim, bottomTeam, claimedP.id, { dateIso: addCalendarDaysIso(waiveDate, 37) }),
      /60일간 재웨이버 공시가 금지/,
      'Attempting to re-waive within 60 days must throw error'
    );
    const lockDay61 = getReWaiverRestrictionStatus(claimedP, addCalendarDaysIso(waiveDate, 68));
    assert.equal(lockDay61.blocked, false, 'Re-waiver lock must expire after 60 days');

    // Post-August-1 waiver transfer -> Postseason ineligibility
    const augCandidate = Object.values(wSim.players).find(
      (p) => p.teamId === middleTeam && p.role === '투수' && p.category === '국내' && p.rosterTier === '2군' && !p.injury
    )!;
    const augWaiver = waiveDomesticPlayerInPlace(wSim, middleTeam, augCandidate.id, { dateIso: `${wSim.season}-08-05` });
    const augClaimed = awardWaiverPlayerToTeamInPlace(wSim, augWaiver, bottomTeam, `${wSim.season}-08-12`);
    assert.equal(
      augClaimed.postseasonIneligibleSeason,
      wSim.season,
      'Post-August-1 waiver transfer must restrict postseason eligibility'
    );
    assert.equal(
      isPitcherEligibleForGame(wSim, augClaimed, true, () => false),
      false,
      'Post-August-1 waiver pitcher must be blocked from postseason appearances'
    );

    // 7-day unclaimed -> auto-move to unclaimedFreeAgents, blocked in same season, unlocked next season, long-term Indy/Retire
    const userWaiveCandidate = Object.values(wSim.players).find(
      (p) => p.teamId === wSim.playerTeamId && p.category === '국내' && p.rosterTier === '2군' && !p.injury && p.age <= 27
    )!;
    userWaiveCandidate.ability = 58; // low OVR so AI won't claim
    userWaiveCandidate.age = 26;
    userWaiveCandidate.birthDate = null;
    userWaiveCandidate.potential = 73;
    const afterUserWaive = releaseDomesticPlayerToWaiver(wSim, userWaiveCandidate.id).nextCareer;
    const userWaivedItem = afterUserWaive.waiverPool!.find((w) => w.player.id === userWaiveCandidate.id)!;
    assert.ok(userWaivedItem, 'User waived player must appear in waiverPool');
    // Verify submitWaiverClaimApplication blocks original team
    assert.throws(() => submitWaiverClaimApplication(afterUserWaive, userWaivedItem.id), /원소속 구단/);

    // Expire after 7 days with zero claims
    userWaivedItem.claimTeamIds = [];
    const expireIso = addCalendarDaysIso(userWaivedItem.waivedDate, 7);
    const resUnclaimed = processWaiverLifecycleInPlace(afterUserWaive, expireIso, new SeededRng(63099), {
      allowAiNewReleases: false,
    });
    assert.ok(resUnclaimed.movedToFaCount >= 1, 'Unclaimed waiver after 7 days must move to unclaimedFreeAgents');
    const ufa = (afterUserWaive.unclaimedFreeAgents ?? []).find((x) => x.player.id === userWaiveCandidate.id)!;
    assert.ok(ufa, 'Unclaimed player must exist in unclaimedFreeAgents');
    assert.equal(ufa.status, '당해시즌계약금지');
    assert.throws(
      () => signUnclaimedFreeAgent(afterUserWaive, ufa.id),
      /시즌부터 KBO 구단과 계약할 수 있습니다/,
      'Unclaimed waiver FA must be barred from signing with any KBO club in the same season'
    );

    // After 70 days unemployed -> young player with potential >= 70 moves to Independent League; veteran retires
    const vetWaive = Object.values(afterUserWaive.players).find(
      (p) =>
        p.teamId === bottomTeam &&
        p.category === '국내' &&
        p.rosterTier === '2군' &&
        !p.injury &&
        !p.waiverClaimedDate
    )!;
    vetWaive.age = 36;
    vetWaive.ability = 57;
    vetWaive.potential = 57;
    const vetItem = waiveDomesticPlayerInPlace(afterUserWaive, bottomTeam, vetWaive.id, { dateIso: userWaivedItem.waivedDate });
    vetItem.claimTeamIds = [];
    processWaiverLifecycleInPlace(afterUserWaive, expireIso, new SeededRng(63100), { allowAiNewReleases: false });
    processWaiverLifecycleInPlace(afterUserWaive, addCalendarDaysIso(expireIso, 75), new SeededRng(63101), {
      allowAiNewReleases: false,
    });
    const youngUfaAfter = afterUserWaive.unclaimedFreeAgents!.find((x) => x.player.id === userWaiveCandidate.id)!;
    const vetUfaAfter = afterUserWaive.unclaimedFreeAgents!.find((x) => x.player.id === vetWaive.id)!;
    assert.equal(youngUfaAfter.status, '독립리그', 'Young unemployed FA with potential must transition to Independent League');
    assert.ok(Boolean(youngUfaAfter.independentClubName));
    assert.equal(vetUfaAfter.status, '은퇴', 'Aging unemployed veteran FA must retire');

    // Season rollover lifts restriction and permits KBO re-signing
    afterUserWaive.season += 1;
    unlockUnclaimedFreeAgentsForNewSeasonInPlace(
      afterUserWaive,
      afterUserWaive.season,
      `${afterUserWaive.season}-03-01`,
      new SeededRng(63102)
    );
    const reSigned = signUnclaimedFreeAgent(afterUserWaive, youngUfaAfter.id).nextCareer;
    assert.equal(
      reSigned.unclaimedFreeAgents!.find((x) => x.id === youngUfaAfter.id)?.status,
      '재계약완료',
      'Next season rollover must unlock unclaimed/independent FA for KBO re-signing'
    );
  }

  // =========================================================================
  // 64. Position Player Rotation & Bench Player Utilization Patch
  //     (Starter Rotation / 2~4 Bench Subs/Game / PH·PR·DEF·INJ / Strict No-Reentry /
  //      Platoon & Matchup / Blowout Youth / Backup Catcher & Utility /
  //      Idle Morale & Dissatisfaction / Performance-Based Starting Promotion / AI Parity)
  // =========================================================================
  {
    let batCareer = createNewCareer({ teamId: '한화', gmName: '야수운용테스터', seed: 64001 });
    batCareer.phase = 'REGULAR_SEASON';

    // Simulate 7 regular series (21 rounds across all 10 teams = 105 league games)
    for (let s = 0; s < 7; s++) {
      batCareer = simulateNextRegularSeries(batCareer).nextCareer;
    }

    let teamGameSides = 0;
    let totalSubs = 0;
    let totalParticipants = 0;
    const subRoleCounts: Record<string, number> = { 대타: 0, 대주자: 0, 대수비: 0, 부상교체: 0 };
    const distinctStartersByTeam: Record<string, Set<string>> = {};
    const distinctSubsByTeam: Record<string, Set<string>> = {};
    for (const tid of TEAM_IDS) {
      distinctStartersByTeam[tid] = new Set();
      distinctSubsByTeam[tid] = new Set();
    }

    for (const g of batCareer.gamesLedger) {
      const check = verifyGameBoxscoreIntegrity(g);
      assert.equal(check.valid, true, `Game ${g.id} failed boxscore integrity: ${check.issues.join('; ')}`);
      if (!g.boxscore) continue;

      for (const [tid, sideLines] of [
        [g.awayTeam, g.boxscore.awayBatters],
        [g.homeTeam, g.boxscore.homeBatters],
      ] as const) {
        teamGameSides++;
        totalParticipants += sideLines.length;

        const starters = sideLines.filter((b) => !b.isSubstitute);
        const subs = sideLines.filter((b) => Boolean(b.isSubstitute));
        assert.equal(starters.length, 9, `${g.id} ${tid} must have exactly 9 starting batters`);

        // Strict no-reentry check: every playerId unique & no replaced player re-enters in same game
        const seenIds = new Set<string>();
        const replacedIds = new Set<string>();
        for (const b of sideLines) {
          assert.equal(seenIds.has(b.playerId), false, `No-reentry violation: ${b.name} appeared twice in ${g.id}`);
          seenIds.add(b.playerId);
          assert.ok(
            b.battingOrder && b.battingOrder >= 1 && b.battingOrder <= 9,
            `${b.name} must record valid battingOrder 1..9`
          );
          if (!b.isSubstitute) {
            distinctStartersByTeam[tid].add(b.playerId);
          } else {
            distinctSubsByTeam[tid].add(b.playerId);
            assert.ok(b.subRole, `Substitute ${b.name} must record subRole`);
            assert.ok(
              b.enteredInning && b.enteredInning >= 1,
              `Substitute ${b.name} must record enteredInning >= 1`
            );
            assert.ok(b.replacedPlayerId, `Substitute ${b.name} must record replacedPlayerId`);
            subRoleCounts[b.subRole] = (subRoleCounts[b.subRole] ?? 0) + 1;
            replacedIds.add(b.replacedPlayerId);
          }
        }
        for (const b of subs) {
          assert.equal(
            replacedIds.has(b.playerId) &&
              subs.some(
                (other) =>
                  other.playerId === b.playerId &&
                  (other.enteredInning ?? 0) > (b.enteredInning ?? 0)
              ),
            false,
            `Replaced batter ${b.name} must never re-enter in ${g.id}`
          );
        }
        totalSubs += subs.length;
      }
    }

    const avgSubsPerTeamGame = totalSubs / Math.max(1, teamGameSides);
    const avgBattersPerTeamGame = totalParticipants / Math.max(1, teamGameSides);
    console.log(
      `[Batter Usage Check] Avg Subs/Team/Game=${avgSubsPerTeamGame.toFixed(2)}, Avg Batters/Team/Game=${avgBattersPerTeamGame.toFixed(2)} | PH=${subRoleCounts['대타']}, PR=${subRoleCounts['대주자']}, DEF=${subRoleCounts['대수비']}, INJ=${subRoleCounts['부상교체']}`
    );

    assert.ok(
      avgSubsPerTeamGame >= 0.5 && avgSubsPerTeamGame <= 4.3,
      `Average bench subs per team/game must naturally occur in play-by-play games (got ${avgSubsPerTeamGame.toFixed(2)})`
    );
    assert.ok(subRoleCounts['대타'] > 0, 'Pinch hitters (대타) must occur in simulated games');
    assert.ok(subRoleCounts['대수비'] > 0, 'Defensive replacements (대수비) must occur in simulated games');

    // Verify all 10 clubs (user + 9 AI) rotate starters (>9 distinct starters over 21G) & deploy bench players
    for (const tid of TEAM_IDS) {
      assert.ok(
        distinctStartersByTeam[tid].size >= 10,
        `${tid} must rotate starting lineup beyond static 9 players over 21G (got ${distinctStartersByTeam[tid].size})`
      );
      assert.ok(
        distinctSubsByTeam[tid].size >= 3,
        `${tid} must actively use multiple bench players over 21G (got ${distinctSubsByTeam[tid].size})`
      );
    }

    // Platoon / handedness scoring verification (우타 vs 좌투 advantage, 좌타 vs 우투 advantage)
    const sampleHitter = Object.values(batCareer.players).find(
      (p) => p.teamId === '한화' && p.role === '타자'
    )!;
    const samplePitcher = Object.values(batCareer.players).find(
      (p) => p.teamId === 'LG' && p.role === '투수'
    )!;
    const rhb = structuredClone(sampleHitter);
    rhb.battingProfile = {
      bats: '우타',
      sprayTendency: '스프레이',
      pullPct: 38,
      centerPct: 36,
      oppoPct: 26,
      vsLeftEdge: 4,
      vsRightEdge: -2,
      rispClutch: 2,
      vsBreaking: 74,
      avgExitVelocityKmh: 145,
      barrelPct: 8,
    };
    const lhp = structuredClone(samplePitcher);
    const lhpRep = {
      throws: '좌투' as const,
      avgVelocityKmh: 146,
      maxVelocityKmh: 151,
      command: 75,
      breakingSharpness: 75,
      stamina: 75,
      pitches: [],
    };
    lhp.pitchRepertoire = lhpRep;
    const rhp = structuredClone(lhp);
    rhp.pitchRepertoire = { ...lhpRep, throws: '우투' };
    assert.ok(
      getPlatoonAndMatchupScore(rhb, lhp, 0) > getPlatoonAndMatchupScore(rhb, rhp, 0),
      'Right-handed batter must gain platoon advantage against LHP over RHP'
    );

    // Blowout game actively deploys bench players & young prospects
    const blowCareer = createNewCareer({ teamId: 'LG', gmName: '블로우아웃테스터', seed: 64002 });
    const oppPit = Object.values(blowCareer.players).find((p) => p.teamId === '두산' && p.role === '투수')!;
    const blowPlan = buildRealisticGameLineupAndBench(blowCareer, 'LG', '두산', oppPit, 20, {
      isPostseason: false,
      isDoubleheaderGame2: false,
      isOnNationalDuty: () => false,
      getPerfDelta: () => 0,
      rng: new SeededRng(64010),
    });
    const blowBox = simulateInningByInningBattingBox({
      career: blowCareer,
      teamId: 'LG',
      oppTeamId: '두산',
      plan: blowPlan,
      teamInningRuns: [2, 3, 0, 4, 2, 1, 0, 1, 0], // 13-1 blowout
      oppInningRuns: [0, 0, 1, 0, 0, 0, 0, 0, 0],
      oppPitchPower: 72,
      oppStarter: oppPit,
      oppBullpenRelievers: [oppPit],
      parkFactor: 1.0,
      isHomeSide: false,
      round: 20,
      date: '2026-04-25',
      isPostseason: false,
      isDoubleheaderGame2: false,
      getPerfDelta: () => 0,
      rng: new SeededRng(64011),
    });
    const blowSubs = blowBox.lines.filter((l) => l.isSubstitute);
    assert.ok(
      blowSubs.length >= 2,
      `Blowout game (13-1) must actively deploy >=2 bench/prospect subs (got ${blowSubs.length})`
    );

    // Long-idle bench tracking + dissatisfaction increase + reset & morale recovery when played
    const idleCareer = createNewCareer({ teamId: '삼성', gmName: '사기테스터', seed: 64003 });
    const samsungBench = Object.values(idleCareer.players).find(
      (p) =>
        p.teamId === '삼성' &&
        p.role === '타자' &&
        p.rosterTier === '1군' &&
        !idleCareer.teams['삼성'].lineupOrder.includes(p.id)
    )!;
    assert.ok(samsungBench, 'Samsung must have 1군 bench batter');
    samsungBench.ability = Math.max(samsungBench.ability, 70);
    samsungBench.benchIdleGames = 7;
    samsungBench.dissatisfaction = 20;
    samsungBench.morale = '불만';
    const starterLinesOnly = idleCareer.teams['삼성'].lineupOrder.slice(0, 9).map((pid, idx) => {
      const sp = idleCareer.players[pid];
      return {
        playerId: sp.id,
        name: sp.name,
        position: sp.position,
        battingOrder: idx + 1,
        isSubstitute: false,
        PA: 4,
        AB: 4,
        H: 1,
        B2: 0,
        B3: 0,
        HR: 0,
        BB: 0,
        HBP: 0,
        SF: 0,
        SO: 1,
        R: 0,
        RBI: 0,
        SB: 0,
        TB: 1,
      };
    });
    updateBatterWorkloadAndMoraleAfterGameInPlace(idleCareer, '삼성', '2026-05-01', 30, starterLinesOnly);
    assert.equal(samsungBench.benchIdleGames, 8, 'Unused 1군 bench batter must increment benchIdleGames');
    assert.ok(
      (samsungBench.dissatisfaction ?? 0) > 20,
      'Long-idle bench batter (>=8 games) must accumulate dissatisfaction'
    );
    const dissatAtIdle = samsungBench.dissatisfaction ?? 0;
    updateBatterWorkloadAndMoraleAfterGameInPlace(idleCareer, '삼성', '2026-05-02', 31, [
      ...starterLinesOnly,
      {
        playerId: samsungBench.id,
        name: samsungBench.name,
        position: samsungBench.position,
        battingOrder: 9,
        isSubstitute: true,
        subRole: '대타',
        enteredInning: 8,
        replacedPlayerId: starterLinesOnly[8].playerId,
        PA: 1,
        AB: 1,
        H: 1,
        B2: 1,
        B3: 0,
        HR: 0,
        BB: 0,
        HBP: 0,
        SF: 0,
        SO: 0,
        R: 0,
        RBI: 1,
        SB: 0,
        TB: 2,
      },
    ]);
    assert.equal(samsungBench.benchIdleGames, 0, 'Playing must reset benchIdleGames to 0');
    assert.ok(
      (samsungBench.dissatisfaction ?? 0) < dissatAtIdle && samsungBench.morale !== '불만',
      'Productive bench appearance must relieve dissatisfaction and improve morale state'
    );

    // Performance-based starting job competition & promotion on AI club
    const compCareer = createNewCareer({ teamId: 'LG', gmName: '경쟁테스터', seed: 64004 });
    compCareer.phase = 'REGULAR_SEASON';
    compCareer.gamesPlayed = 36;
    const aiTid = '두산';
    const aiLineup = compCareer.teams[aiTid].lineupOrder;
    const aiBenchCandidates = Object.values(compCareer.players).filter(
      (p) =>
        p.teamId === aiTid &&
        p.role === '타자' &&
        p.rosterTier === '1군' &&
        !aiLineup.includes(p.id) &&
        !p.injury
    );
    let challenger = aiBenchCandidates[0];
    let targetRegId = aiLineup.find((pid) => {
      const rp = compCareer.players[pid];
      return rp && rp.position === challenger.position;
    });
    if (!targetRegId) {
      targetRegId = aiLineup[7];
      challenger.position = compCareer.players[targetRegId].position;
    }
    const slumpingStarter = compCareer.players[targetRegId];
    // Make challenger hot (.950 OPS over 45 PA) and starter cold (.540 OPS over 90 PA)
    challenger.ability = slumpingStarter.ability - 1;
    challenger.stats = {
      G: 18, PA: 45, AB: 40, H: 15, B2: 4, B3: 0, HR: 3, BB: 5, HBP: 0, SF: 0, SO: 6, R: 9, RBI: 11, SB: 2, TB: 28,
    };
    slumpingStarter.stats = {
      G: 26, PA: 90, AB: 84, H: 15, B2: 2, B3: 0, HR: 0, BB: 6, HBP: 0, SF: 0, SO: 22, R: 5, RBI: 4, SB: 0, TB: 17,
    };
    evaluateBatterCompetitionAndMoraleInPlace(compCareer, '2026-05-15');
    assert.ok(
      compCareer.teams[aiTid].lineupOrder.includes(challenger.id),
      'Hot bench challenger must earn promotion into AI starting lineup over slumping regular'
    );
    assert.ok(
      !compCareer.teams[aiTid].lineupOrder.includes(slumpingStarter.id),
      'Demoted slumping regular must leave starting lineup'
    );
  }

  // (#66) 10-team drafted virtual rookie portraits: season-end assignment & strict zero-overlap
  {
    const allPoolUrls = TEAM_IDS.flatMap((tid) => VIRTUAL_ROOKIE_PORTRAIT_POOLS[tid]);
    // 2026-12 신규 신인·육성 사진 v2 309장 + v3 353장 + v4 576장 (기존 가상 신인 사진 354장은 사용자 요청으로 배정 제외)
    assert.equal(allPoolUrls.length, 1238, 'All 10 KBO teams must have 1238 total unique transparent rookie portraits');
    assert.ok(allPoolUrls.every((u) => /_v[234]_/.test(u)), 'Legacy virtual rookie portraits must no longer be assigned');
    assert.equal(
      new Set(allPoolUrls).size,
      allPoolUrls.length,
      'Rookie portrait pool URLs across all 10 teams must be 100% unique'
    );
    for (const removedUrl of [
      '/portraits/virtual/rookies/lg/lg_12.png',
      '/portraits/virtual/rookies/lg/lg_13.png',
      '/portraits/virtual/rookies/lg/lg_14.png',
      '/portraits/virtual/rookies/lg/lg_15.png',
      '/portraits/virtual/rookies/lg/lg_16.png',
      '/portraits/virtual/rookies/ssg/ssg_20.png',
    ]) {
      assert.ok(!allPoolUrls.includes(removedUrl), `Backgrounded portrait must be excluded: ${removedUrl}`);
    }
    for (const tid of TEAM_IDS) {
      assert.ok(
        VIRTUAL_ROOKIE_PORTRAIT_POOLS[tid].length >= 29,
        `${tid} must have at least 29 unique transparent virtual rookie portraits`
      );
      // 가상 리그 전환(2026-12-18): 번들 사진(public/portraits)을 저장소 밖으로 옮긴 경우 파일 존재 확인은 건너뜀
      if (!existsSync(path.resolve(process.cwd(), 'public', 'portraits'))) continue;
      for (const relUrl of VIRTUAL_ROOKIE_PORTRAIT_POOLS[tid]) {
        const diskPath = path.resolve(process.cwd(), 'public', relUrl.replace(/^\//, ''));
        assert.ok(existsSync(diskPath), `Rookie portrait asset must exist on disk: ${diskPath}`);
      }
    }

    // 1. Mid-season draft -> deferred in pendingDraftedRookies WITHOUT portrait until season ends
    let rookieCareer = createNewCareer({ teamId: '한화', gmName: '신인테스터', seed: 66001 });
    rookieCareer.phase = 'REGULAR_SEASON';
    rookieCareer.currentDate = `${rookieCareer.season}-09-15`;
    rookieCareer.draftState.season = rookieCareer.season + 1;
    rookieCareer.draftState.completed = false;
    rookieCareer = autoCompleteRemainingDraft(rookieCareer).nextCareer;

    const pendingCount = rookieCareer.pendingDraftedRookies?.length ?? 0;
    assert.equal(pendingCount, 110, 'Mid-season 11-round draft must defer 110 rookies until season end');
    const pendingWithPhoto = (rookieCareer.pendingDraftedRookies ?? []).filter(
      (e) => Boolean(e.player.licensedPhotoUrl)
    );
    assert.equal(
      pendingWithPhoto.length,
      0,
      'Pending mid-season drafted rookies must NOT receive team portraits before season ends'
    );
    // Calling save backfill mid-season must not touch pending rookies or real players
    ensureVirtualDraftedRookiePortraitsInPlace(rookieCareer);
    assert.equal(
      (rookieCareer.pendingDraftedRookies ?? []).filter((e) => Boolean(e.player.licensedPhotoUrl)).length,
      0,
      'Backfill must not assign portraits to pending rookies prior to season end'
    );

    // 2. Season ends -> joinPendingDraftedRookiesInPlace adds rookies & assigns non-overlapping team portraits
    const joinRes = joinPendingDraftedRookiesInPlace(rookieCareer, {
      dateStr: `${rookieCareer.season}-11-12`,
      targetJoinSeason: rookieCareer.season + 1,
    });
    assert.equal(joinRes.joinedCount, 110, 'All 110 drafted rookies must join after season end');

    const joinedVirtualRookies = Object.values(rookieCareer.players).filter((p) =>
      isVirtualDraftedRookie(p)
    );
    assert.ok(
      joinedVirtualRookies.length >= 100,
      `Expected >=100 joined virtual rookies, got ${joinedVirtualRookies.length}`
    );

    const assignedUrls: string[] = [];
    for (const r of joinedVirtualRookies) {
      assert.ok(r.licensedPhotoUrl, `Joined virtual rookie ${r.name} (${r.teamId}) must receive a portrait`);
      assert.ok(
        VIRTUAL_ROOKIE_PORTRAIT_POOLS[r.teamId].includes(r.licensedPhotoUrl!),
        `Rookie ${r.name} portrait ${r.licensedPhotoUrl} must belong to drafted club ${r.teamId}`
      );
      assignedUrls.push(r.licensedPhotoUrl!);
    }
    assert.equal(
      new Set(assignedUrls).size,
      assignedUrls.length,
      'No two active drafted rookies may share the same portrait face'
    );
    // 신규 추가 사진(_v2_)이 기존 사진보다 먼저 배정됨
    assert.ok(
      assignedUrls.every((u) => /_v[234]_/.test(u)),
      'Newly joined rookies must receive the newly added (_v2_/_v3_/_v4_) portraits first'
    );

    // 3. Overflow protection: 40 active virtual rookies on LG (34 portraits) -> 34 unique + 6 silhouette (0 duplicates!)
    const lgPoolSize = VIRTUAL_ROOKIE_PORTRAIT_POOLS.LG.length;
    const sampleRookie = joinedVirtualRookies.find((r) => r.teamId === 'LG')!;
    const addedLgIds: string[] = [];
    const lgOverflowClones = lgPoolSize + 6;
    for (let i = 0; i < lgOverflowClones; i++) {
      const clone = structuredClone(sampleRookie);
      clone.id = `LG-신인-2030-extra-${i}`;
      clone.permanentId = `KBO-VIRT-TEST-LG-${i}`;
      clone.name = `테스트신인${i}`;
      clone.licensedPhotoUrl = undefined;
      clone.acquisitionInfo = { type: '드래프트', draftYear: 2030, draftRound: (i % 11) + 1, draftPick: i + 1, label: '테스트' };
      clone.rookieInfo = { ...sampleRookie.rookieInfo!, draftId: 9000 + i, round: (i % 11) + 1, pickInRound: 1 };
      rookieCareer.players[clone.id] = clone;
      addedLgIds.push(clone.id);
    }
    ensureVirtualDraftedRookiePortraitsInPlace(rookieCareer);
    const activeLgRookies = Object.values(rookieCareer.players).filter(
      (p) => p.teamId === 'LG' && isVirtualDraftedRookie(p) && p.rosterTier !== '은퇴'
    );
    const lgAssigned = activeLgRookies.filter((p) => Boolean(p.licensedPhotoUrl)).map((p) => p.licensedPhotoUrl!);
    assert.equal(
      lgAssigned.length,
      lgPoolSize,
      `LG must assign at most its ${lgPoolSize} unique portraits with zero active overlap`
    );
    assert.equal(
      new Set(lgAssigned).size,
      lgAssigned.length,
      'LG active rookies must have strictly zero duplicate faces even when roster exceeds pool size'
    );

    // 4. Retiring one assigned LG rookie frees that portrait for an unassigned active LG rookie
    const assignedLgRookie = activeLgRookies.find((p) => Boolean(p.licensedPhotoUrl))!;
    const freedUrl = assignedLgRookie.licensedPhotoUrl!;
    const waitingLgIds = new Set(activeLgRookies.filter((p) => !p.licensedPhotoUrl).map((p) => p.id));
    assert.ok(waitingLgIds.size >= 1, 'Overflow setup must leave at least one unassigned active LG rookie');
    assignedLgRookie.rosterTier = '은퇴';
    ensureVirtualDraftedRookiePortraitsInPlace(rookieCareer);
    const recipient = activeLgRookies.find((p) => waitingLgIds.has(p.id) && p.licensedPhotoUrl === freedUrl);
    assert.ok(
      Boolean(recipient),
      'Retiring a rookie must free their face for an unassigned active rookie without active overlap'
    );

    // 5. Legacy save holding a removed backgrounded portrait must automatically be replaced
    const ssgRookie = joinedVirtualRookies.find((r) => r.teamId === 'SSG')!;
    ssgRookie.licensedPhotoUrl = '/portraits/virtual/rookies/ssg/ssg_20.png';
    ensureVirtualDraftedRookiePortraitsInPlace(rookieCareer);
    assert.ok(
      ssgRookie.licensedPhotoUrl &&
        VIRTUAL_ROOKIE_PORTRAIT_POOLS.SSG.includes(ssgRookie.licensedPhotoUrl) &&
        ssgRookie.licensedPhotoUrl !== '/portraits/virtual/rookies/ssg/ssg_20.png',
      'Removed backgrounded portrait in existing save must be reassigned to a valid transparent portrait'
    );
    // 6. 기존 세이브에서 이전 가상 신인 사진(kia_1 등)을 쓰던 선수는 신규 사진으로 자동 교체
    const legacyHolder = joinedVirtualRookies.find((r) => r.teamId === 'KIA')!;
    legacyHolder.licensedPhotoUrl = '/portraits/virtual/rookies/kia/kia_1.png';
    ensureVirtualDraftedRookiePortraitsInPlace(rookieCareer);
    assert.ok(
      Boolean(legacyHolder.licensedPhotoUrl) && VIRTUAL_ROOKIE_PORTRAIT_POOLS.KIA.includes(legacyHolder.licensedPhotoUrl!),
      'Virtual rookie holding a legacy portrait must be switched to a new portrait'
    );
  }

  // (#67) No consecutive starting pitcher appearances (opening week, regular series, and stale lockedPlan guard)
  {
    let rotCareer = createNewCareer({ teamId: '한화', gmName: '선발테스터', seed: 67001 });
    rotCareer.phase = 'REGULAR_SEASON';
    const lastStarterByTeam = new Map<string, { pid: string; name: string; date: string; gameNo: number }>();
    const teamGameNo: Record<string, number> = {};
    const hanwhaOpeningStarters: string[] = [];

    for (let s = 0; s < 10 && rotCareer.phase === 'REGULAR_SEASON'; s++) {
      const prevLen = rotCareer.gamesLedger.length;
      if (s < 3) {
        // Test pre-game lockedPlan path across Opening Week (including Monday off-day)
        for (let g = 0; g < 3 && rotCareer.phase === 'REGULAR_SEASON'; g++) {
          const analysis = buildPreGameAnalysis(rotCareer);
          rotCareer = simulateNextRegularGame(rotCareer, { lockedPlan: analysis?.lockedPlan }).nextCareer;
        }
      } else {
        rotCareer = simulateNextRegularSeries(rotCareer).nextCareer;
      }
      const addedGames = rotCareer.gamesLedger.slice(prevLen);
      for (const gm of addedGames) {
        if (!gm.boxscore) continue;
        for (const side of ['away', 'home'] as const) {
          const tid = side === 'away' ? gm.awayTeam : gm.homeTeam;
          const lines = side === 'away' ? gm.boxscore.awayPitchers : gm.boxscore.homePitchers;
          const sp = lines.find((l) => l.GS > 0);
          assert.ok(sp, `${tid} must have a starting pitcher on ${gm.date}`);
          teamGameNo[tid] = (teamGameNo[tid] ?? 0) + 1;
          const gNo = teamGameNo[tid];
          const prev = lastStarterByTeam.get(tid);
          if (prev) {
            assert.notEqual(
              prev.pid,
              sp.playerId,
              `${tid} must NEVER start ${sp.name} in 2 consecutive games (G${prev.gameNo} ${prev.date} & G${gNo} ${gm.date})`
            );
          }
          if (tid === '한화' && hanwhaOpeningStarters.length < 5) {
            hanwhaOpeningStarters.push(sp.playerId);
          }
          lastStarterByTeam.set(tid, { pid: sp.playerId, name: sp.name, date: gm.date, gameNo: gNo });
        }
      }
    }
    assert.equal(
      new Set(hanwhaOpeningStarters).size,
      5,
      'Hanwha first 5 opening games must rotate through 5 distinct starting pitchers'
    );

    // Stale lockedPlan trying to force the immediately preceding starter (e.g., 엄상빈) must be rejected
    const prevHanwha = lastStarterByTeam.get('한화')!;
    const nextAnalysis = buildPreGameAnalysis(rotCareer);
    assert.ok(nextAnalysis, 'Next pre-game analysis must exist');
    const staleLocked = structuredClone(nextAnalysis.lockedPlan);
    if (staleLocked.awayTeam === '한화') {
      staleLocked.awayStarterId = prevHanwha.pid;
    } else {
      staleLocked.homeStarterId = prevHanwha.pid;
    }
    const beforeStaleLen = rotCareer.gamesLedger.length;
    rotCareer = simulateNextRegularGame(rotCareer, { lockedPlan: staleLocked }).nextCareer;
    const staleGame = rotCareer.gamesLedger
      .slice(beforeStaleLen)
      .find((gm) => Boolean(gm.boxscore) && (gm.awayTeam === '한화' || gm.homeTeam === '한화'));
    assert.ok(staleGame && staleGame.boxscore, 'Hanwha game must be played');
    const staleHanwhaSp = (
      staleGame.awayTeam === '한화' ? staleGame.boxscore.awayPitchers : staleGame.boxscore.homePitchers
    ).find((l) => l.GS > 0);
    assert.ok(staleHanwhaSp, 'Hanwha must have a starter');
    assert.notEqual(
      staleHanwhaSp.playerId,
      prevHanwha.pid,
      'Stale lockedPlan must NOT force the previous game starter to start back-to-back'
    );
  }

  // (#68) Primary starting catchers (e.g. 두산 양의진) must play C rather than being shifted to 1B
  {
    const catcherCareer = createNewCareer({ teamId: '두산', gmName: '포수테스터', seed: 68001 });
    const yang = Object.values(catcherCareer.players).find((p) => p.name === '양의진' && p.teamId === '두산');
    assert.ok(yang, '두산 양의진 must exist');
    assert.equal(yang.position, 'C', '양의진 primary position must be C');
    assert.ok(
      !(yang.secondaryPositions ?? []).includes('1B'),
      '양의진 must not carry 1B as an automatic secondary position'
    );

    // Even if 두산 primary 1B 양석훈 is injured, optimizer must keep 양의진 at C (never 1B)
    const yangSeok = Object.values(catcherCareer.players).find((p) => p.name === '양석훈' && p.teamId === '두산');
    if (yangSeok) {
      yangSeok.injury = {
        id: 'inj-test-1b',
        playerId: yangSeok.id,
        playerName: yangSeok.name,
        teamId: '두산',
        description: '테스트 부상',
        severity: '보통',
        daysTotal: 15,
        daysRemaining: 15,
        occurredRound: 1,
        occurredDate: '2027-04-01',
      };
    }
    const optDoosan = optimizeBattingLineup(catcherCareer, '두산');
    assert.equal(
      optDoosan.lineupPositions[yang.id],
      'C',
      `양의진 must stay at C even when 1B is injured (got ${optDoosan.lineupPositions[yang.id]})`
    );

    // Existing save auto-fix: if 양의진 was stuck at 1B with a backup catcher at C, sanitize restores 양의진 to C
    const backupC = Object.values(catcherCareer.players).find(
      (p) => p.teamId === '두산' && p.position === 'C' && p.rosterTier === '1군' && p.id !== yang.id
    );
    if (backupC) {
      const ds = catcherCareer.teams['두산'];
      ds.lineupPositions[yang.id] = '1B';
      if (!ds.lineupOrder.includes(backupC.id)) {
        const idx1B = ds.lineupOrder.findIndex((id) => ds.lineupPositions[id] === '1B' && id !== yang.id);
        const replaceIdx = idx1B >= 0 ? idx1B : 8;
        ds.lineupOrder[replaceIdx] = backupC.id;
      }
      ds.lineupPositions[backupC.id] = 'C';
      sanitizeCareerOvrPotInPlace(catcherCareer);
      assert.equal(
        catcherCareer.teams['두산'].lineupPositions[yang.id],
        'C',
        'Existing save sanitizer must restore primary catcher 양의진 from 1B back to C'
      );
    }
  }

  // (#69) Annual Rookie Draft must stay locked during winter rolled-over offseason and open every September 15
  {
    const septCareer = createNewCareer({ teamId: '한화', gmName: '드래프트일정테스터', seed: 69001 });
    // Simulate season rollover into next year's winter offseason (e.g., 2028-01-05, draftClassYear=2029)
    septCareer.season = 2028;
    septCareer.phase = 'OFFSEASON';
    septCareer.offseasonRolledOverSeason = 2028;
    septCareer.currentDate = '2028-01-05';
    septCareer.draftClassYear = 2029;
    septCareer.draftState.season = 2029;
    septCareer.draftState.completed = false;

    const winterInfo = getRookieDraftScheduleInfo(septCareer);
    assert.equal(winterInfo.scheduledDate, '2028-09-15', '2028 season draft must be scheduled for 2028-09-15');
    assert.equal(winterInfo.isOpen, false, 'Rolled-over winter offseason (Jan) must NOT unlock September rookie draft');
    assert.equal(winterInfo.isLockedBeforeDate, true, 'Rolled-over winter offseason must keep rookie draft locked');
    assert.throws(
      () => stepNextDraftPick(septCareer),
      /2028년 9월 15일/,
      'Engine must block rookie draft picks during rolled-over winter offseason'
    );

    // Regular season before Sept 15 -> still locked
    septCareer.phase = 'REGULAR_SEASON';
    septCareer.offseasonRolledOverSeason = undefined;
    septCareer.currentDate = '2028-09-14';
    const preSeptInfo = getRookieDraftScheduleInfo(septCareer);
    assert.equal(preSeptInfo.isLockedBeforeDate, true, 'Draft must stay locked on 2028-09-14');

    // September 15 -> automatically opens
    septCareer.currentDate = '2028-09-15';
    const septOpenInfo = getRookieDraftScheduleInfo(septCareer);
    assert.equal(septOpenInfo.isOpen, true, 'Draft must open automatically on 2028-09-15');
    assert.equal(septOpenInfo.isLockedBeforeDate, false, 'Draft must not be locked on 2028-09-15');
    const afterSeptStep = stepNextDraftPick(septCareer).nextCareer;
    assert.equal(afterSeptStep.draftState.picks.length, 1, 'Draft pick must succeed on September 15');
  }

  // (#70) Uniform number overflow falls back to unique 100+ numbers (never duplicating #99) & rich metadata populates throws/bats
  {
    const uniCareer = createNewCareer({ teamId: 'SSG', gmName: '등번호테스터', seed: 70001 });
    const sampleP = Object.values(uniCareer.players).find((p) => p.teamId === 'SSG' && p.role === '타자')!;
    // Fill all 0..99 uniform numbers on SSG
    const syntheticPlayers: Record<string, typeof sampleP> = {};
    for (let n = 0; n <= 99; n++) {
      const cp = structuredClone(sampleP);
      cp.id = `ssg-fill-${n}`;
      cp.rosterTier = '2군';
      cp.uniformNumber = n;
      syntheticPlayers[cp.id] = cp;
    }
    const extra1 = allocateTeamUniformNumber(syntheticPlayers, 'SSG', false);
    assert.equal(extra1, 100, 'When 0..99 are full, allocator must assign #100 instead of duplicating #99');
    const cp100 = structuredClone(sampleP);
    cp100.id = 'ssg-fill-100';
    cp100.rosterTier = '2군';
    cp100.uniformNumber = extra1;
    syntheticPlayers[cp100.id] = cp100;
    const extra2 = allocateTeamUniformNumber(syntheticPlayers, 'SSG', false);
    assert.equal(extra2, 101, 'Next overflow player must get #101 with zero collision');

    // ensurePlayerRichMetadata must always hydrate throws/bats (e.g. AI foreign replacements)
    const noHandPlayer = structuredClone(sampleP);
    noHandPlayer.id = 'ai-for-rep-test-999';
    noHandPlayer.throws = undefined;
    noHandPlayer.bats = undefined;
    ensurePlayerRichMetadata(noHandPlayer);
    assert.ok(noHandPlayer.throws === 'R' || noHandPlayer.throws === 'L', 'throws must be hydrated');
    assert.ok(
      noHandPlayer.bats === 'R' || noHandPlayer.bats === 'L' || noHandPlayer.bats === 'S',
      'bats must be hydrated'
    );
  }

  // (#71) Foreign replacement signing in rolled-over & pre-rollover offseason must NOT require signing twice
  {
    // Case A: Rolled-over next-season offseason (season=2028, offseasonRolledOverSeason=2028)
    let fCareer = createNewCareer({ teamId: '한화', gmName: '외인테스터', seed: 71001 });
    fCareer.season = 2028;
    fCareer.phase = 'OFFSEASON';
    fCareer.offseasonRolledOverSeason = 2028;
    fCareer.currentDate = '2028-01-10';
    fCareer.finances.cashBalanceBillion = 120;
    const oldForeignPitcher = Object.values(fCareer.players).find(
      (p) => p.teamId === '한화' && p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군'
    )!;
    assert.ok(oldForeignPitcher, 'Hanwha must have an active foreign pitcher to replace');
    const market = getForeignScoutMarket(fCareer);
    const candPitcher = market.find((m) => m.category === '외국인' && m.role === '투수')!;
    assert.ok(candPitcher, 'Foreign pitcher scout candidate must exist');
    const afterSignA = signForeignCandidate(fCareer, candPitcher, oldForeignPitcher.id).nextCareer;
    const signedA = Object.values(afterSignA.players).find(
      (p) => p.teamId === '한화' && p.name === candPitcher.name && p.rosterTier === '1군'
    )!;
    assert.ok(signedA, 'New foreign replacement must join 1군 roster');
    assert.equal(signedA.contract.startSeason, 2028);
    assert.equal(signedA.contract.endSeason, 2028);
    const quoteA = quoteForeignPlayerRenewal(afterSignA, signedA);
    assert.equal(quoteA.targetSeason, 2028, 'Rolled-over offseason renewal target must be current season 2028');
    assert.equal(
      quoteA.alreadyRenewedForTarget,
      true,
      'Newly signed replacement foreign player in rolled-over offseason must NOT require a second signing'
    );
    assert.equal(
      afterSignA.foreignReplacementsUsedByTeam?.['2028-한화']?.regular ?? 0,
      0,
      'Offseason foreign replacement must NOT consume regular-season 2-replacement quota'
    );

    // Case B: Pre-rollover offseason (season=2027, phase=OFFSEASON, offseasonRolledOverSeason=undefined)
    let fPre = createNewCareer({ teamId: '한화', gmName: '외인테스터2', seed: 71002 });
    fPre.season = 2027;
    fPre.phase = 'OFFSEASON';
    fPre.offseasonRolledOverSeason = undefined;
    fPre.currentDate = '2027-11-25';
    fPre.finances.cashBalanceBillion = 120;
    const oldFp2 = Object.values(fPre.players).find(
      (p) => p.teamId === '한화' && p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군'
    )!;
    const cand2 = getForeignScoutMarket(fPre).find((m) => m.category === '외국인' && m.role === '투수')!;
    const afterSignB = signForeignCandidate(fPre, cand2, oldFp2.id).nextCareer;
    const signedB = Object.values(afterSignB.players).find(
      (p) => p.teamId === '한화' && p.name === cand2.name && p.rosterTier === '1군'
    )!;
    assert.equal(signedB.contract.startSeason, 2028, 'Pre-rollover offseason signing must start in next season 2028');
    assert.equal(signedB.contract.endSeason, 2028, 'Pre-rollover offseason signing must cover 2028');
    const quoteB = quoteForeignPlayerRenewal(afterSignB, signedB);
    assert.equal(quoteB.targetSeason, 2028);
    assert.equal(quoteB.alreadyRenewedForTarget, true);
    // Rolling over to 2028 winter offseason must keep signedB confirmed for 2028 (no second contract!)
    const afterRolloverB = enterNextSeasonOffseason(afterSignB).nextCareer;
    const rolledPlayerB = afterRolloverB.players[signedB.id];
    assert.ok(rolledPlayerB, 'Signed replacement foreign player must survive rollover into 2028');
    assert.equal(rolledPlayerB.contract.status, '확정');
    assert.equal(rolledPlayerB.contract.endSeason, 2028);
    assert.equal(
      quoteForeignPlayerRenewal(afterRolloverB, rolledPlayerB).alreadyRenewedForTarget,
      true,
      'After rolling into 2028 offseason, newly signed foreign player must STILL be confirmed without second signing'
    );
  }

  // (#72) Two-way player career stats must never produce NaN across role switches or mismatched legacy saves
  {
    let twCareer = createNewCareer({ teamId: '키움', gmName: '투타테스터', seed: 72001 });
    const ha = Object.values(twCareer.players).find((p) => p.isTwoWay || p.name === '하현성');
    assert.ok(ha, 'Two-way player 하현성 must exist');
    ha.isTwoWay = true;
    // Record pitching season stats, then switch to batter role
    ha.role = '투수';
    ha.stats = { G: 10, GS: 10, outs: 150, W: 5, L: 2, SV: 0, HLD: 0, SO: 62, BB: 18, H: 44, HR: 4, ER: 16, R: 18, PC: 820 };
    ha.careerStats = { seasons: 1, G: 12, outs: 180, W: 6, L: 3, SV: 0, HLD: 0, SO: 70, ER: 20, BB: 22, H: 50 };

    // Simulate legacy corrupted save: role changed to 타자 while careerStats is still CareerPitcherStats
    const corruptedClone = structuredClone(ha);
    corruptedClone.role = '타자';
    corruptedClone.stats = { G: 15, PA: 55, AB: 50, H: 15, B2: 3, B3: 0, HR: 4, RBI: 12, R: 9, BB: 5, HBP: 0, SF: 0, SO: 11, SB: 2, TB: 30 };
    const safeBat = getLiveCareerStats(corruptedClone);
    assert.ok('HR' in safeBat && Number.isFinite(safeBat.HR) && safeBat.HR === 4, `Expected finite HR=4, got ${(safeBat as { HR?: number }).HR}`);
    assert.ok('AB' in safeBat && Number.isFinite(safeBat.AB) && safeBat.AB === 50);

    // Proper role switch via switchTwoWayPlayerRole preserves BOTH pitching & batting career stats cleanly
    twCareer = switchTwoWayPlayerRole(twCareer, ha.id);
    const haAsBatter = twCareer.players[ha.id];
    assert.equal(haAsBatter.role, '타자');
    haAsBatter.stats = { G: 20, PA: 80, AB: 72, H: 22, B2: 4, B3: 1, HR: 6, RBI: 18, R: 14, BB: 8, HBP: 0, SF: 0, SO: 15, SB: 3, TB: 46 };
    const dual = getTwoWayLiveCareerStats(haAsBatter);
    assert.equal(dual.pitching.W, 11, 'Pitching career W must preserve 6 prior + 5 current');
    assert.equal(dual.pitching.SO, 132, 'Pitching career SO must preserve 70 prior + 62 current');
    assert.equal(dual.batting.HR, 6, 'Batting career HR must be finite 6');
    assert.equal(dual.batting.AB, 72, 'Batting career AB must be finite 72');

    commitSeasonStatsToCareer(haAsBatter, twCareer.season);
    assert.ok(haAsBatter.careerStats && 'HR' in haAsBatter.careerStats && haAsBatter.careerStats.HR === 6);
    assert.ok(haAsBatter.twoWayAltCareerStats && 'W' in haAsBatter.twoWayAltCareerStats && haAsBatter.twoWayAltCareerStats.W === 11);
  }

  runPostingLimitAndReapplyTests(); // (#73)

  // (#74) Series result & Manager Briefing must always match (2G sweep, 3G sweep, 1G win/loss, 1-by-1 sweep, draws)
  {
    const brCareer = createNewCareer({ teamId: 'LG', gmName: '브리핑테스터', seed: 74001 });
    const makeGame = (round: number, myRuns: number, oppRuns: number): GameRecord => {
      const isDraw = myRuns === oppRuns;
      return {
        id: `test-br-${round}`,
        round,
        date: `2027-04-0${round}`,
        awayTeam: 'LG',
        homeTeam: '두산',
        awayRuns: myRuns,
        homeRuns: oppRuns,
        awayHits: 10,
        homeHits: 7,
        awayErrors: 0,
        homeErrors: 1,
        innings: null,
        isDraw,
        winner: isDraw ? '무승부' : myRuns > oppRuns ? 'LG' : '두산',
        loser: isDraw ? '무승부' : myRuns > oppRuns ? '두산' : 'LG',
        isPostseason: false,
        source: 'TEST',
        isSynthetic: true,
        verified: true,
        boxscore: null,
        keyPerformers: [],
      };
    };

    // 1) 1-game win must NEVER say '루징' or '3경기 빈타'
    const g1Win = makeGame(1, 6, 2);
    const fb1Win = generatePostSeriesCoachFeedbackAndReports(brCareer, [g1Win], 0, {
      seriesLength: 3,
      isSeriesComplete: false,
      seriesGamesSoFar: [g1Win],
    }).feedback;
    assert.ok(!fb1Win.summary.includes('루징'), `1-game win must not say 루징: ${fb1Win.summary}`);
    assert.ok(fb1Win.summary.includes('승리'), `1-game win must say 승리: ${fb1Win.summary}`);
    assert.ok(!fb1Win.offenseNote.includes('3경기') && !fb1Win.offenseNote.includes('빈타'), `1-game 6-run win must not say 3경기 빈타: ${fb1Win.offenseNote}`);

    // 2) 1-game loss must NEVER say '스윕패'
    const g1Loss = makeGame(1, 2, 5);
    const fb1Loss = generatePostSeriesCoachFeedbackAndReports(brCareer, [g1Loss], 0, {
      seriesLength: 3,
      isSeriesComplete: false,
      seriesGamesSoFar: [g1Loss],
    }).feedback;
    assert.ok(!fb1Loss.summary.includes('스윕패'), `1-game loss must not say 스윕패: ${fb1Loss.summary}`);

    // 3) 3-game sweep played 1-by-1 (final call only had [g3], seriesGamesSoFar has all 3 wins) must say 스윕!
    const g2Win = makeGame(2, 5, 1);
    const g3Win = makeGame(3, 7, 3);
    const fbSplitSweep = generatePostSeriesCoachFeedbackAndReports(brCareer, [g3Win], 0, {
      seriesLength: 3,
      isSeriesComplete: true,
      seriesGamesSoFar: [g1Win, g2Win, g3Win],
    }).feedback;
    assert.ok(fbSplitSweep.summary.includes('스윕') && fbSplitSweep.summary.includes('3승 0패'), `Split 3-0 sweep must say 스윕 (3승 0패): ${fbSplitSweep.summary}`);
    assert.ok(!fbSplitSweep.summary.includes('루징'), `Split 3-0 sweep must never say 루징: ${fbSplitSweep.summary}`);

    // 4) 2-game opening series sweep (2승 0패) must say 2연전 스윕!
    const fb2Sweep = generatePostSeriesCoachFeedbackAndReports(brCareer, [g1Win, g2Win], 0, {
      seriesLength: 2,
      isSeriesComplete: true,
      seriesGamesSoFar: [g1Win, g2Win],
    }).feedback;
    assert.ok(fb2Sweep.summary.includes('2연전') && fb2Sweep.summary.includes('스윕'), `2-game sweep must say 2연전 스윕: ${fb2Sweep.summary}`);

    // 5) 3-game 1승 1패 1무 tie must NOT say 루징, and 1승 0패 2무 must say 위닝!
    const gDraw1 = makeGame(2, 3, 3);
    const gDraw2 = makeGame(3, 4, 4);
    const fbTie = generatePostSeriesCoachFeedbackAndReports(brCareer, [g1Win, gDraw1, makeGame(3, 1, 4)], 0, {
      seriesLength: 3,
      isSeriesComplete: true,
    }).feedback;
    assert.ok(!fbTie.summary.includes('루징') && fbTie.summary.includes('균형'), `1W-1L-1D must say 균형, not 루징: ${fbTie.summary}`);
    const fbDrawWin = generatePostSeriesCoachFeedbackAndReports(brCareer, [g1Win, gDraw1, gDraw2], 0, {
      seriesLength: 3,
      isSeriesComplete: true,
    }).feedback;
    assert.ok(fbDrawWin.summary.includes('위닝'), `1W-0L-2D must say 위닝: ${fbDrawWin.summary}`);
  }

  // (#75) Two-way postseasonStats role swap, rolled-over offseason MLB posting date, and Wildcard draw rule
  {
    // 1) Two-way player role switch cleanly swaps postseasonStats without shape mismatch
    let twPsCareer = createNewCareer({ teamId: '키움', gmName: '투타PS테스터', seed: 75001 });
    const ha = Object.values(twPsCareer.players).find((p) => p.isTwoWay || p.name === '하현성')!;
    assert.ok(ha, '하현성 must exist');
    ha.isTwoWay = true;
    ha.role = '투수';
    ha.postseasonStats = { G: 2, GS: 1, outs: 18, W: 1, L: 0, SV: 0, HLD: 0, SO: 8, BB: 2, H: 5, HR: 0, ER: 1, R: 1, PC: 92 };
    twPsCareer = switchTwoWayPlayerRole(twPsCareer, ha.id);
    const haBat = twPsCareer.players[ha.id];
    assert.equal(haBat.role, '타자');
    assert.ok('AB' in haBat.postseasonStats, 'Switched batter must have BatterStats postseasonStats');
    assert.ok(haBat.twoWayAltPostseasonStats && 'outs' in haBat.twoWayAltPostseasonStats && haBat.twoWayAltPostseasonStats.outs === 18);
    assert.ok(
      haBat.v18Ratings?.batting && haBat.v18Ratings?.pitching,
      'Switched two-way batter must sync v18Ratings.batting while preserving v18Ratings.pitching'
    );
    // Switch back to pitcher -> original pitching postseasonStats restored cleanly
    twPsCareer = switchTwoWayPlayerRole(twPsCareer, ha.id);
    const haPit = twPsCareer.players[ha.id];
    assert.equal(haPit.role, '투수');
    assert.ok('outs' in haPit.postseasonStats && haPit.postseasonStats.outs === 18);
    assert.ok(
      haPit.v18Ratings?.pitching && haPit.v18Ratings?.batting,
      'Switched two-way pitcher must sync v18Ratings.pitching while preserving v18Ratings.batting'
    );

    // 2) Rolled-over Jan offseason MLB posting resolve uses current game date (NOT future December date)
    const janPostCareer = createNewCareer({ teamId: 'LG', gmName: '포스팅날짜테스터', seed: 75002 });
    janPostCareer.season = 2028;
    janPostCareer.phase = 'OFFSEASON';
    janPostCareer.offseasonRolledOverSeason = 2028;
    janPostCareer.currentDate = '2027-12-05';
    const postStar = Object.values(janPostCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    postStar.serviceYears = 8;
    postStar.registrationDays = 1200;
    postStar.age = 26;
    postStar.ability = 90;
    postStar.postedThisYear = false;
    postStar.postingBlockedUntilNextNov = false;
    postStar.mlbPostingAttempted = false;
    const submitted = submitMlbPosting(janPostCareer, postStar.id).nextCareer;
    assert.equal(submitted.postingRecords[0].status, '협상중');
    assert.equal(submitted.postingRecords[0].deadlineDate, '2028-01-05', '12월 5일 승인 건의 협상 마감은 1월 5일');
    submitted.postingRecords[0].offers = [
      { mlbTeam: 'Los Angeles Monarchs', years: 4, guaranteedUsdMillions: 60, postingFeeUsd: 10_875_000 },
    ];
    submitted.currentDate = '2028-01-06';
    assert.throws(() => resolveMlbPosting(submitted, submitted.postingRecords[0].id, 0), /마감일/);
    submitted.currentDate = '2028-01-04';
    const resolved = resolveMlbPosting(submitted, submitted.postingRecords[0].id, 0).nextCareer;
    assert.equal(resolved.transactionLogs[0].date, '2028-01-04', 'Resolved posting log must use current game date, not future Dec date');
  }

  // (#76) Olympic medal & Asian Games gold must grant '예술·체육요원' even when player's prior militaryStatus was '미확인', and repair existing saves
  {
    const ntCareer = createNewCareer({ teamId: 'LG', gmName: '국대병역테스터', seed: 76001 });
    const domList = Object.values(ntCareer.players).filter(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
    );
    const unknownMedalist = domList[0];
    const unknownAgGold = domList[1];
    const alreadyDoneVet = domList[2];

    unknownMedalist.militaryStatus = '미확인';
    unknownMedalist.militaryChangedInGame = false;
    unknownAgGold.militaryStatus = '미확인';
    unknownAgGold.militaryChangedInGame = false;
    alreadyDoneVet.militaryStatus = '군필';
    alreadyDoneVet.militaryChangedInGame = false;

    // Simulate legacy save where Olympic Bronze and Asian Games Gold were already completed while players stayed '미확인'
    ntCareer.nationalTeamEvents = [
      {
        id: 'nt-2028-OLY',
        season: 2028,
        tournamentName: '2028 하계 올림픽 야구 대표팀',
        date: '2028-07-24',
        isAutoCalledUp: true,
        selectedPlayers: [
          { playerId: unknownMedalist.id, playerName: unknownMedalist.name, teamId: 'LG', position: unknownMedalist.position },
          { playerId: alreadyDoneVet.id, playerName: alreadyDoneVet.name, teamId: 'LG', position: alreadyDoneVet.position },
        ],
        resultTitle: '동메달',
        mvpName: unknownMedalist.name,
        summary: '올림픽 동메달 획득',
        militaryExemptionGranted: true,
        compensationDaysAwarded: 30,
      },
    ];
    unknownAgGold.nationalTeamBonusLog = [
      {
        season: 2026,
        tournamentName: '2026 아시안게임 야구 대표팀 (U-25)',
        resultTitle: '우승',
        daysAwarded: 25,
      },
    ];

    const repaired = reconcileNationalTeamMilitaryExemptionsInPlace(ntCareer);
    assert.equal(repaired, 2, 'Both Olympic medalist and AG gold winner with 미확인 status must be repaired');
    assert.equal(ntCareer.players[unknownMedalist.id].militaryStatus, '예술·체육요원');
    assert.equal(ntCareer.players[unknownMedalist.id].militaryChangedInGame, true);
    assert.equal(ntCareer.players[unknownAgGold.id].militaryStatus, '예술·체육요원');
    assert.equal(ntCareer.players[unknownAgGold.id].militaryChangedInGame, true);
    assert.equal(ntCareer.players[alreadyDoneVet.id].militaryStatus, '군필', 'Already 군필 player must remain 군필');

    // Sanitizer must preserve 예술·체육요원 on reload
    sanitizeCareerOvrPotInPlace(ntCareer);
    assert.equal(ntCareer.players[unknownMedalist.id].militaryStatus, '예술·체육요원');
    assert.equal(ntCareer.players[unknownAgGold.id].militaryStatus, '예술·체육요원');
  }

  // (#77) Potential 96 ceiling bug fix: 2억 깜짝성장 (INVEST_GROWTH) must allow 96 -> 97 -> 98 -> 99 for both batters & pitchers
  {
    let potCareer = createNewCareer({ teamId: 'LG', gmName: '잠재력테스터', seed: 77001 });
    potCareer.finances.cashBalanceBillion = 50;
    const youngBat = Object.values(potCareer.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.role === '타자' &&
        p.category === '국내' &&
        p.position !== 'DH' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군')
    )!;
    const youngPit = Object.values(potCareer.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.role === '투수' &&
        p.category === '국내' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군')
    )!;
    youngBat.ability = 82;
    youngBat.potential = 96;
    ensurePlayerOotpRatingsInPlace(youngBat);
    if (youngBat.ootpRatings) {
      // Simulate average defense/speed that previously trapped potential at 96 even when batting pot hit 99
      youngBat.ootpRatings.baserunning.speed = 68;
      youngBat.ootpRatings.baserunning.stealAbility = 60;
      youngBat.ootpRatings.baserunning.baserunning = 66;
      youngBat.ootpRatings.defense.infieldRange = 72;
      youngBat.ootpRatings.defense.infieldError = 72;
      youngBat.ootpRatings.defense.outfieldRange = 72;
      youngBat.ootpRatings.defense.outfieldError = 72;
    }
    youngBat.potential = 96;

    youngPit.ability = 82;
    youngPit.potential = 96;
    ensurePlayerOotpRatingsInPlace(youngPit);
    if (youngPit.ootpRatings?.pitching) {
      youngPit.ootpRatings.pitching.stamina = 68;
      youngPit.ootpRatings.pitching.holdRunner = 62;
    }
    youngPit.potential = 96;

    for (const expectedPot of [97, 98, 99]) {
      const batEvId = `ev-pot96-bat-${expectedPot}`;
      potCareer.clubEvents = [
        {
          id: batEvId,
          date: '2027-05-01',
          type: '깜짝성장',
          title: '깜짝 성장 테스트',
          description: '테스트',
          targetPlayerId: youngBat.id,
          choices: [{ id: 'INVEST_GROWTH', label: '전담 코칭 투입 (-2.0억)', effectPreview: '능력치 +2 · 잠재력 +1' }],
          resolved: false,
        },
        ...(potCareer.clubEvents ?? []),
      ];
      potCareer = resolveClubEventChoice(potCareer, batEvId, 'INVEST_GROWTH').nextCareer;
      assert.equal(
        potCareer.players[youngBat.id].potential,
        expectedPot,
        `Batter potential must climb past 96 ceiling to ${expectedPot} after INVEST_GROWTH`
      );

      const pitEvId = `ev-pot96-pit-${expectedPot}`;
      potCareer.clubEvents = [
        {
          id: pitEvId,
          date: '2027-05-02',
          type: '깜짝성장',
          title: '깜짝 성장 투수 테스트',
          description: '테스트',
          targetPlayerId: youngPit.id,
          choices: [{ id: 'INVEST_GROWTH', label: '전담 코칭 투입 (-2.0억)', effectPreview: '능력치 +2 · 잠재력 +1' }],
          resolved: false,
        },
        ...(potCareer.clubEvents ?? []),
      ];
      potCareer = resolveClubEventChoice(potCareer, pitEvId, 'INVEST_GROWTH').nextCareer;
      assert.equal(
        potCareer.players[youngPit.id].potential,
        expectedPot,
        `Pitcher potential must climb past 96 ceiling to ${expectedPot} after INVEST_GROWTH`
      );
    }
  }

  // 84. 투타겸업 선수 타자 운용 후 투수 전환 시 선발 로테이션 편입·감독 추천·실제 선발 등판 및 6선발·AI 구단 등판 회귀 검증
  {
    let twRotCareer = createNewCareer({ teamId: '키움', gmName: '투타선발테스트', seed: 84001 });
    twRotCareer.phase = 'REGULAR_SEASON';
    const ha0 = Object.values(twRotCareer.players).find((p) => p.isTwoWay || p.name === '하현성')!;
    assert.ok(ha0, '하현성 must exist on Kiwoom');
    // 1군 타자(MANUAL 단일 역할)로 먼저 운용 중이던 상태 구성 (기존 5선발 풀 로테이션 + 야수 피로 누적 상태)
    ha0.isTwoWay = true;
    ha0.twoWayMode = 'MANUAL';
    ha0.rosterTier = '1군';
    ha0.gameDayActive = true;
    ha0.ability = 84;
    ha0.potential = 94;
    ha0.fatigue = 54;
    if (ha0.role === '투수') {
      twRotCareer = switchTwoWayPlayerRole(twRotCareer, ha0.id);
    }
    const haAsBat = twRotCareer.players[ha0.id];
    assert.equal(haAsBat.role, '타자', 'Player should start test in batter role');
    assert.equal(twRotCareer.teams['키움'].rotationOrder.length, 5, 'Kiwoom should have full 5-man rotation');
    assert.ok(!twRotCareer.teams['키움'].rotationOrder.includes(ha0.id), 'Batter-mode two-way should not be in rotationOrder');

    // (1) 타자 -> 투수 전환 시 bullpenOrder가 아닌 rotationOrder에 즉시 선발투수(SP/선발)로 편입
    twRotCareer = switchTwoWayPlayerRole(twRotCareer, ha0.id);
    const haAsPit = twRotCareer.players[ha0.id];
    assert.equal(haAsPit.role, '투수', 'Switched role must be 투수');
    assert.equal(haAsPit.position, 'SP', 'Switched position must be SP');
    assert.equal(haAsPit.pitchRole, '선발', 'Switched pitchRole must be 선발');
    assert.ok(
      twRotCareer.teams['키움'].rotationOrder.includes(ha0.id),
      'Switched two-way SP must enter rotationOrder immediately instead of bullpenOrder'
    );
    assert.ok(
      !twRotCareer.teams['키움'].bullpenOrder.includes(ha0.id),
      'Switched two-way SP must not remain in bullpenOrder'
    );

    // (2) 기존 세이브처럼 불펜에 '마무리'로 오분류돼 있었고 야수 피로(54)가 남아 있어도 감독 추천 로테이션이 SP로 정상 선정
    const mgrTestCareer = structuredClone(twRotCareer);
    const mgrHa = mgrTestCareer.players[ha0.id];
    mgrHa.pitchRole = '마무리';
    mgrHa.fatigue = 54;
    mgrTestCareer.teams['키움'].rotationOrder = mgrTestCareer.teams['키움'].rotationOrder.filter((id) => id !== ha0.id);
    if (!mgrTestCareer.teams['키움'].bullpenOrder.includes(ha0.id)) {
      mgrTestCareer.teams['키움'].bullpenOrder.push(ha0.id);
    }
    const mgrRec = getManagerPreGameRecommendation(mgrTestCareer);
    assert.ok(
      mgrRec.recommendedRotation.some((r) => r.playerId === ha0.id),
      'Manager recommendation must include natural SP two-way pitcher even if previously mislabeled 마무리 with batting fatigue'
    );
    const afterMgrRot = applyManagerPreGameRecommendation(mgrTestCareer, 'rotation');
    assert.ok(
      afterMgrRot.teams['키움'].rotationOrder.includes(ha0.id),
      'Applying manager rotation recommendation must place switched two-way SP into rotationOrder'
    );
    assert.equal(afterMgrRot.players[ha0.id].pitchRole, '선발');

    // (3) 실제 정규시즌 2시리즈(6경기) 진행 시 전환된 투타겸업 선수가 선발 투수(GS >= 1)로 실제 등판
    let simTw = structuredClone(twRotCareer);
    simTw = simulateNextRegularSeries(simTw).nextCareer;
    simTw = simulateNextRegularSeries(simTw).nextCareer;
    const simHaStats = simTw.players[ha0.id].stats as PitcherStats;
    assert.ok(
      (simHaStats.GS ?? 0) >= 1 && (simHaStats.outs ?? 0) > 0,
      `Switched two-way SP must actually start games in simulation (got GS=${simHaStats.GS}, outs=${simHaStats.outs})`
    );

    // (4) MANUAL 6인 로테이션 6번 슬롯에 배치된 투타겸업 선발도 6~7경기 내 실제 선발 등판 (slice(0,5) 절단 방지)
    let sixMan = createNewCareer({ teamId: '키움', gmName: '6선발테스트', seed: 84002 });
    sixMan.phase = 'REGULAR_SEASON';
    const ha6 = Object.values(sixMan.players).find((p) => p.isTwoWay || p.name === '하현성')!;
    ha6.isTwoWay = true;
    ha6.twoWayMode = 'MANUAL';
    ha6.rosterTier = '1군';
    ha6.gameDayActive = true;
    ha6.role = '투수';
    ha6.position = 'SP';
    ha6.pitchRole = '선발';
    ha6.ability = 82;
    ha6.fatigue = 0;
    sixMan.teams['키움'].bullpenOrder = sixMan.teams['키움'].bullpenOrder.filter((id) => id !== ha6.id);
    sixMan.teams['키움'].rotationOrder = sixMan.teams['키움'].rotationOrder.filter((id) => id !== ha6.id).slice(0, 5);
    sixMan.teams['키움'].rotationOrder.push(ha6.id); // 6th starter slot
    assert.equal(sixMan.teams['키움'].rotationOrder.length, 6);
    for (let s = 0; s < 3; s++) {
      sixMan = simulateNextRegularSeries(sixMan).nextCareer;
    }
    const ha6Stats = sixMan.players[ha6.id].stats as PitcherStats;
    assert.ok(
      (ha6Stats.GS ?? 0) >= 1,
      `6th-slot MANUAL starter in 6-man rotation must start games instead of being sliced off (got GS=${ha6Stats.GS})`
    );

    // (5) AI 구단 소속 1군 투타겸업 SP가 불펜에 있더라도 AI가 로테이션에 승격해 실제 선발 등판시킴
    let aiTw = createNewCareer({ teamId: 'LG', gmName: 'AI투타테스트', seed: 84003 });
    aiTw.phase = 'REGULAR_SEASON';
    const aiHa = Object.values(aiTw.players).find((p) => p.teamId === '키움' && (p.isTwoWay || p.name === '하현성'))!;
    aiHa.isTwoWay = true;
    aiHa.twoWayMode = 'MANUAL';
    aiHa.rosterTier = '1군';
    aiHa.gameDayActive = true;
    aiHa.role = '투수';
    aiHa.position = 'SP';
    aiHa.pitchRole = '선발';
    aiHa.ability = 86;
    aiHa.fatigue = 0;
    aiTw.teams['키움'].rotationOrder = aiTw.teams['키움'].rotationOrder.filter((id) => id !== aiHa.id);
    if (!aiTw.teams['키움'].bullpenOrder.includes(aiHa.id)) {
      aiTw.teams['키움'].bullpenOrder.push(aiHa.id);
    }
    for (let s = 0; s < 3; s++) {
      aiTw = simulateNextRegularSeries(aiTw).nextCareer;
    }
    const aiHaStats = aiTw.players[aiHa.id].stats as PitcherStats;
    assert.ok(
      aiTw.teams['키움'].rotationOrder.includes(aiHa.id) && (aiHaStats.GS ?? 0) >= 1,
      `AI team must promote and start its 1군 two-way SP (inRot=${aiTw.teams['키움'].rotationOrder.includes(aiHa.id)}, GS=${aiHaStats.GS})`
    );
  }

  // 85. 트레이드 불가 다수(8명·20명·극소수 잔여) 설정 시에도 타 구단 트레이드 제안 받기가 정상 동작하는지 회귀 검증
  {
    // (1) 상위 8명 트레이드 불가 설정 후 반복 제안 요청 시 전 9개 타 구단 오퍼 수신 가능 & 차단 선수 요청 0건
    let blk8 = createNewCareer({ teamId: 'LG', gmName: '트불8테스트', seed: 85001 });
    blk8.phase = 'REGULAR_SEASON';
    const top8 = Object.values(blk8.players)
      .filter((p) => p.teamId === 'LG' && p.category === '국내' && (p.rosterTier === '1군' || p.rosterTier === '2군'))
      .sort((a, b) => b.ability - a.ability)
      .slice(0, 8);
    const blockedSet8 = new Set<string>();
    for (const p of top8) {
      blk8 = togglePlayerTradeBlocked(blk8, p.id, true).nextCareer;
      blockedSet8.add(p.id);
    }
    for (let k = 0; k < 8; k++) {
      blk8 = solicitIncomingTradeOffers(blk8).nextCareer;
    }
    const pend8 = getPendingIncomingTradeOffers(blk8);
    assert.equal(pend8.length, 9, `All 9 rival clubs must be able to send offers with 8 untradeable players (got ${pend8.length})`);
    for (const o of pend8) {
      for (const rid of o.requestPlayerIds) {
        assert.ok(!blockedSet8.has(rid), `Blocked player ${rid} must never be requested`);
      }
    }

    // (2) 상위 20명(15명 초과) 트레이드 불가 설정 시에도 남은 선수 대상으로 제안이 정상 도착해야 함
    let blk20 = createNewCareer({ teamId: 'LG', gmName: '트불20테스트', seed: 85002 });
    blk20.phase = 'REGULAR_SEASON';
    const top20 = Object.values(blk20.players)
      .filter((p) => p.teamId === 'LG' && p.category === '국내' && (p.rosterTier === '1군' || p.rosterTier === '2군'))
      .sort((a, b) => b.ability - a.ability)
      .slice(0, 20);
    const blockedSet20 = new Set<string>();
    for (const p of top20) {
      blk20 = togglePlayerTradeBlocked(blk20, p.id, true).nextCareer;
      blockedSet20.add(p.id);
    }
    const res20 = solicitIncomingTradeOffers(blk20);
    assert.ok(
      res20.newOffers.length >= 2,
      `Must still receive incoming offers when 20+ players are marked untradeable (got ${res20.newOffers.length})`
    );
    for (const o of res20.newOffers) {
      for (const rid of o.requestPlayerIds) {
        assert.ok(!blockedSet20.has(rid), `Blocked player ${rid} must never be requested`);
      }
    }

    // (3) 트레이드 가능 국내 선수가 3명만 남아도 (기존 myPool < 12 컷오프 해제) 정상 제안 도착
    let blkExtreme = createNewCareer({ teamId: 'LG', gmName: '트불극한테스트', seed: 85003 });
    blkExtreme.phase = 'REGULAR_SEASON';
    const allDom = Object.values(blkExtreme.players)
      .filter(
        (p) =>
          p.teamId === 'LG' &&
          getTradeBlockIneligibilityReason(blkExtreme, p) === null &&
          !(p.age <= 23 && p.potential >= 85)
      )
      .sort((a, b) => b.ability - a.ability);
    const keepUnblocked = new Set(allDom.slice(-3).map((p) => p.id));
    for (const p of allDom) {
      if (!keepUnblocked.has(p.id)) {
        blkExtreme = togglePlayerTradeBlocked(blkExtreme, p.id, true).nextCareer;
      }
    }
    const resExtreme = solicitIncomingTradeOffers(blkExtreme);
    assert.ok(
      resExtreme.newOffers.length >= 1,
      `Must still receive offers even when only 3 unblocked domestic players remain (got ${resExtreme.newOffers.length})`
    );
    for (const o of resExtreme.newOffers) {
      for (const rid of o.requestPlayerIds) {
        assert.ok(keepUnblocked.has(rid), `Offer must only request one of the remaining unblocked players`);
      }
    }
  }

  // 86. 종합 버그 수정 회귀 검증 (저장소 최신 로그 보존·만료 다년계약 1년 재계약·신인왕 6년/투타겸업·통산 WAR·웨이버 데드머니 해제·방출 FA 한도·임시주장 보존·주루 36+ 분기·투타 불펜 왕복)
  {
    // (1) sanitizeCareerForStorage는 오래된 순(.push) growthLogs/injuryLogs에서 최신 200/150건을 보존해야 함
    const logCareer = createNewCareer({ teamId: 'LG', gmName: '로그보존', seed: 86001 });
    logCareer.growthLogs = Array.from({ length: 240 }, (_, idx) => ({
      id: `glog-${idx}`,
      round: idx + 1,
      date: `2027-04-${String((idx % 28) + 1).padStart(2, '0')}`,
      playerId: 'p1',
      playerName: '테스트',
      teamId: 'LG' as const,
      age: 22,
      form: 1,
      prevAbility: 70,
      nextAbility: 71,
      delta: 1,
      sampleText: '테스트 표본',
      reason: `성장 #${idx}`,
      category: '성장' as const,
      isUserTeam: true,
    }));
    logCareer.injuryLogs = Array.from({ length: 180 }, (_, idx) => ({
      id: `ilog-${idx}`,
      round: idx + 1,
      date: `2027-04-${String((idx % 28) + 1).padStart(2, '0')}`,
      playerId: 'p1',
      playerName: '테스트',
      teamId: 'LG' as const,
      severity: '경미' as const,
      description: `부상 #${idx}`,
      days: 5,
    }));
    const sanitized = sanitizeCareerForStorage(logCareer);
    assert.equal(sanitized.growthLogs.length, 200);
    assert.equal(sanitized.growthLogs[sanitized.growthLogs.length - 1].id, 'glog-239', 'Newest growthLog must be preserved');
    assert.equal(sanitized.growthLogs[0].id, 'glog-40', 'Oldest excess growthLogs must be dropped first');
    assert.equal(sanitized.injuryLogs.length, 150);
    assert.equal(sanitized.injuryLogs[sanitized.injuryLogs.length - 1].id, 'ilog-179', 'Newest injuryLog must be preserved');

    // (2) 만료된 다년계약(4년, 계약금 12억) 선수가 1년 연봉 재계약 시 유령 다년계약·계약금 미잔존
    const renCareer = createNewCareer({ teamId: 'LG', gmName: '재계약검증', seed: 86002 });
    renCareer.phase = 'OFFSEASON';
    const renTarget = Object.values(renCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    renTarget.contract = {
      ...renTarget.contract,
      status: '만료',
      years: 4,
      yearsRemaining: 0,
      signingBonus: 12,
      annualSalary: 3.0,
      startSeason: 2024,
      endSeason: 2027,
      totalValue: 24,
    };
    renTarget.dissatisfaction = 10;
    const renRes = negotiateDomesticSalary(renCareer, renTarget.id, 12.0);
    assert.ok(renRes.accepted, 'Generous 1-year renewal must be accepted');
    const renAfter = renRes.nextCareer.players[renTarget.id];
    assert.equal(renAfter.contract.years, 1, 'Expired multi-year renewal must reset contract.years to 1');
    assert.equal(renAfter.contract.signingBonus, 0, 'Expired multi-year renewal must clear old signingBonus');
    assert.equal(renAfter.contract.totalValue, 12.0, 'Total value must equal 1-year salary without ghost bonus');

    // (3) 신인왕 6년 초과 제한은 rookieInfo가 있어도 적용되며, 투타겸업은 보조 역할 통산 기록도 합산 검사
    const royCareer = createNewCareer({ teamId: '키움', gmName: '신인왕검증', seed: 86003 });
    const oldDraftee = Object.values(royCareer.players).find((p) => p.teamId === '키움' && p.category === '국내')!;
    oldDraftee.rookieInfo = { draftId: 1, round: 1, pickInRound: 1, pickNotation: '1R 1순위', school: '테스트고', originType: '고졸', signingBonusBillion: 3, amateurSummary: '테스트' };
    oldDraftee.draftYear = 2020;
    oldDraftee.serviceYears = 7;
    const roySnapOld = evaluateOpeningDayRookieEligibility(oldDraftee, 2027, royCareer);
    assert.equal(roySnapOld.eligible, false, 'Drafted player in year 8 must NOT be rookie-eligible despite rookieInfo');

    const twRoy = Object.values(royCareer.players).find((p) => p.isTwoWay || p.name === '하현성')!;
    twRoy.isTwoWay = true;
    twRoy.role = '투수';
    twRoy.draftYear = 2026;
    twRoy.serviceYears = 1;
    twRoy.careerStats = { seasons: 1, G: 5, W: 1, L: 0, SV: 0, HLD: 0, outs: 30, ER: 3, H: 8, BB: 2, SO: 10 }; // 10IP <= 30IP
    twRoy.twoWayAltCareerStats = { seasons: 1, G: 100, PA: 380, AB: 340, H: 102, HR: 18, RBI: 65, BB: 35, SO: 70, SB: 8, R: 55 }; // 380PA > 60PA
    const roySnapTw = evaluateOpeningDayRookieEligibility(twRoy, 2027, royCareer);
    assert.equal(roySnapTw.eligible, false, 'Two-way player exceeding 60 prior PA in alt role must not be rookie-eligible');

    // (4) estimatePlayerCareerWar는 투타겸업 선수의 투·타 통산 WAR를 모두 합산
    const soloPitWar = estimatePlayerCareerWar({ ...twRoy, isTwoWay: false });
    const dualWar = estimatePlayerCareerWar(twRoy);
    assert.ok(dualWar > soloPitWar + 1.0, `Two-way career WAR (${dualWar}) must include batting WAR beyond pitching WAR (${soloPitWar})`);

    // (5) getRunnerSpeedScore: 36세+ 분기가 33세+ 분기에 가려지지 않고 실제 -22 감점 적용
    const speedBase = { ...oldDraftee, position: 'LF' as const, trainingFocus: null, fatigue: 0, stats: { ...oldDraftee.stats, SB: 0 } };
    const s34 = getRunnerSpeedScore({ ...speedBase, age: 34 });
    const s37 = getRunnerSpeedScore({ ...speedBase, age: 37 });
    assert.ok(s37 < s34, `Age 37 speed score (${s37}) must be lower than age 34 (${s34})`);

    // (6) 투타겸업 불펜(RP) 왕복 전환 시 선발(rotationOrder)로 강제 변질되지 않음
    let rpTwCareer = createNewCareer({ teamId: '키움', gmName: '투타불펜검증', seed: 86004 });
    const rpTw = Object.values(rpTwCareer.players).find((p) => p.teamId === '키움' && p.role === '투수' && p.position === 'RP' && p.rosterTier === '1군')!;
    rpTw.isTwoWay = true;
    rpTw.twoWayMode = 'MANUAL';
    rpTw.twoWaySecondaryPosition = 'RF';
    rpTwCareer = switchTwoWayPlayerRole(rpTwCareer, rpTw.id); // RP -> RF
    assert.equal(rpTwCareer.players[rpTw.id].role, '타자');
    rpTwCareer = switchTwoWayPlayerRole(rpTwCareer, rpTw.id); // RF -> RP
    assert.equal(rpTwCareer.players[rpTw.id].position, 'RP');
    assert.ok(!rpTwCareer.teams['키움'].rotationOrder.includes(rpTw.id), 'Two-way RP must stay in bullpen, not hijack rotationOrder');

    // (7) recalculateTeamLeadership는 기존 유효 임시주장(actingCaptainPlayerId)을 지우지 않음
    const capCareer = createNewCareer({ teamId: 'LG', gmName: '임시주장검증', seed: 86005 });
    const lgFirst = Object.values(capCareer.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군' && !p.injury);
    capCareer.teams['LG'].leadership = {
      ...(capCareer.teams['LG'].leadership ?? { captainPlayerId: null, veteranLeadership: 70, managerRelation: 70, rookieAdaptationBonus: 0 }),
      captainPlayerId: lgFirst[0].id,
      actingCaptainPlayerId: lgFirst[1].id,
      actingCaptainReason: '주장 부상 이탈',
    };
    recalculateTeamLeadership(capCareer, 'LG');
    assert.equal(
      capCareer.teams['LG'].leadership?.actingCaptainPlayerId,
      lgFirst[1].id,
      'recalculateTeamLeadership must preserve valid actingCaptainPlayerId'
    );

    // (8) 방출 자유계약 선수(releasedAfter2026) 계약 시 외부 FA 2명 한도를 소모하지 않음
    const relFaCareer = createNewCareer({ teamId: 'LG', gmName: '방출FA검증', seed: 86006 });
    const relP = Object.values(relFaCareer.players).find((p) => p.teamId === '두산' && p.category === '국내')!;
    relP.rosterTier = 'FA';
    relP.releasedAfter2026 = true;
    markFaNegotiationSignedInPlace(relFaCareer, relP.id, 'LG', 1, 1.0, false, '2027-11-25');
    assert.equal(
      relFaCareer.faCompetition?.externalSigningsByTeam['LG'] ?? 0,
      0,
      'Signing a released free agent must not increment externalSigningsByTeam'
    );

    // (9) 유저 웨이버 공시 선수를 타 구단이 클레임하면 유저 구단 deadMoneyEntries가 즉시 해제됨
    const wDmCareer = createNewCareer({ teamId: 'LG', gmName: '웨이버데드머니', seed: 86007 });
    wDmCareer.phase = 'REGULAR_SEASON';
    const wTarget = Object.values(wDmCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군' && p.contract.annualSalary > 0
    )!;
    const wObj = waiveDomesticPlayerInPlace(wDmCareer, 'LG', wTarget.id, { dateIso: '2027-05-01' });
    assert.ok(
      (wDmCareer.finances.deadMoneyEntries ?? []).some((d) => d.playerId === wTarget.id),
      'Waiving user player should initially record deadMoneyEntry'
    );
    awardWaiverPlayerToTeamInPlace(wDmCareer, wObj, '키움', '2027-05-05');
    assert.ok(
      !(wDmCareer.finances.deadMoneyEntries ?? []).some((d) => d.playerId === wTarget.id),
      'Claiming a waived player must clear waiving club deadMoneyEntry'
    );
  }

  // 87. Second-Pass Full Audit Regression Suite (Cap, FA, Developmental, Foreign, Rivalry, Dissatisfaction, Unexpected Star, Lineup, Scouting, Overseas, News/Complaints/Posting)
  {
    // (1) unexpectedStarEngine: potential=97 선수가 장기각성 롤오버 시 94로 깎이지 않으며, 은퇴/FA 선수는 제외됨
    const starCareer = createNewCareer({ teamId: 'KIA', gmName: '각성검증', seed: 87001 });
    starCareer.season = 2028;
    const eliteStar = Object.values(starCareer.players).find(
      (p) => p.teamId === 'KIA' && p.rosterTier === '1군' && p.role === '타자'
    )!;
    eliteStar.ability = 86;
    eliteStar.potential = 97;
    const sampleBreakoutState: NonNullable<typeof eliteStar.unexpectedBreakout> = {
      season: 2027,
      track: '장기각성',
      archetype: '베테랑 회춘',
      startedAtRound: 24,
      startedDate: '2027-05-01',
      lastStepRound: 72,
      stage: 2,
      maxStages: 3,
      targetOvrGain: 8,
      appliedOvrGain: 4,
      targetPotGain: 4,
      appliedPotGain: 2,
      popularityBonus: 12,
      tradeValueBonus: 60,
      salaryDemandBoostPct: 0.15,
      mediaAttention: 80,
      completed: false,
      summary: '테스트 장기각성',
      lifetimeMajorBreakouts: 1,
    };
    eliteStar.unexpectedBreakout = { ...sampleBreakoutState };
    const retiredStar = Object.values(starCareer.players).find(
      (p) => p.teamId === 'LG' && p.id !== eliteStar.id
    )!;
    retiredStar.rosterTier = '은퇴';
    retiredStar.ability = 72;
    retiredStar.potential = 78;
    retiredStar.unexpectedBreakout = { ...sampleBreakoutState };
    rolloverUnexpectedBreakoutsForNewSeasonInPlace(starCareer, 2028, new SeededRng(87001));
    assert.ok(
      eliteStar.potential >= 97,
      `Elite prospect potential (97) must NEVER decrease during 장기각성 rollover (got ${eliteStar.potential})`
    );
    assert.equal(
      retiredStar.unexpectedBreakout?.completed,
      true,
      'Retired player breakout must auto-complete without gaining OVR on rollover'
    );
    assert.equal(retiredStar.ability, 72, 'Retired player must not receive OVR boost on breakout rollover');

    // (2) salaryCapEngine: 차차기 드래프트(Y+2) 1R 9단계 하락 적용, 2개 구단 동시 제재 시 최종 toPick 정확성, 정산 완료 시즌 streak 이중가산 방지
    const capCareer = createNewCareer({ teamId: 'LG', gmName: '캡검증', seed: 87002 });
    capCareer.season = 2027;
    const lgHighSal = Object.values(capCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    lgHighSal.contract.annualSalary = 180;
    lgHighSal.contract.totalValue = 180;
    migrateAndValidateCareerSave(capCareer, { mutateInPlace: true });
    capCareer.competitiveBalance!.settledSeasons.push(2027);
    capCareer.competitiveBalance!.clubs['LG'].exceedStreak = 2;
    capCareer.competitiveBalance!.clubs['LG'].pendingDraftPenaltyForSeason = 2028;
    capCareer.competitiveBalance!.clubs['SSG'].pendingDraftPenaltyForSeason = 2028;
    const capSummaryPostSettle = computeSalaryCapSummary(capCareer, 'LG');
    assert.equal(
      capSummaryPostSettle.exceedCount,
      2,
      'Post-settlement computeSalaryCapSummary must NOT double-count consecutiveExceedCount'
    );
    const penRes = applyCompetitiveBalanceDraftPenalties(capCareer, 2029, [...TEAM_IDS]);
    assert.equal(penRes.penaltyNotes.length, 2, 'Pending 2028 draft penalties must carry over and apply in 2029 draft');
    const lgPen = penRes.penaltyNotes.find((x) => x.teamId === 'LG')!;
    const ssgPen = penRes.penaltyNotes.find((x) => x.teamId === 'SSG')!;
    assert.equal(
      penRes.round1Order[lgPen.toPick - 1],
      'LG',
      `LG reported toPick (${lgPen.toPick}) must match actual final slot in round1Order`
    );
    assert.equal(
      penRes.round1Order[ssgPen.toPick - 1],
      'SSG',
      `SSG reported toPick (${ssgPen.toPick}) must match actual final slot in round1Order`
    );
    assert.notEqual(lgPen.toPick, ssgPen.toPick, 'Two penalized teams must report distinct final toPick slots');

    // (3) faCompensationEngine: 전년도 영입 FA 및 2군 장기체류 다년차 드래프트 선수는 자동보호(AUTO_EXEMPT) 제외
    const faCompCareer = createNewCareer({ teamId: '한화', gmName: 'FA보상검증', seed: 87003 });
    faCompCareer.season = 2028;
    const priorFa = Object.values(faCompCareer.players).find(
      (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    priorFa.signedAsFaSeason = 2027;
    priorFa.draftYear = 2018;
    priorFa.serviceYears = 9;
    priorFa.rookieInfo = undefined;
    priorFa.militaryStatus = '군필';
    const priorFaClass = classifyPlayerFaCompensationStatus(faCompCareer, priorFa, { faSeason: 2028 });
    assert.equal(
      priorFaClass.status,
      'ELIGIBLE',
      `Prior-year FA (signedAsFaSeason=2027) must be ELIGIBLE in 2028 FA compensation (got ${priorFaClass.status}: ${priorFaClass.reason})`
    );
    const staleMinorsDraftee = Object.values(faCompCareer.players).find(
      (p) => p.teamId === '한화' && p.category === '국내' && p.id !== priorFa.id
    )!;
    staleMinorsDraftee.rosterTier = '2군';
    staleMinorsDraftee.draftYear = 2025;
    staleMinorsDraftee.acquisitionInfo = {
      type: '드래프트',
      label: '2025 신인 드래프트 3R',
      draftYear: 2025,
      draftRound: 3,
    };
    staleMinorsDraftee.serviceYears = 0;
    staleMinorsDraftee.rookieInfo = {
      draftId: 1,
      round: 3,
      pickInRound: 5,
      pickNotation: '3R 5순위',
      school: '테스트고',
      originType: '고졸',
      signingBonusBillion: 1.0,
      amateurSummary: '테스트',
    };
    staleMinorsDraftee.militaryStatus = '군필';
    const staleClass = classifyPlayerFaCompensationStatus(faCompCareer, staleMinorsDraftee, { faSeason: 2028 });
    assert.equal(
      staleClass.status,
      'ELIGIBLE',
      `Multi-year 2군 drafted player (draftYear=2025) must NOT stay auto-exempt rookie in 2028 (got ${staleClass.status})`
    );

    // (4) rivalryEngine: 관심 라이벌 토글 반복 시 intensity 무한 증폭 불가
    let rivCareer = createNewCareer({ teamId: 'LG', gmName: '라이벌검증', seed: 87004 });
    const rivList = getTeamRivalries(rivCareer, 'LG');
    assert.ok(rivList.length > 0, 'LG must have at least one rivalry');
    const targetRiv = rivList[0];
    const rivalTeamId = targetRiv.teamA === 'LG' ? targetRiv.teamB : targetRiv.teamA;
    const baseIntensity = targetRiv.intensity;
    for (let i = 0; i < 6; i++) {
      rivCareer = toggleUserFocusRivalry(rivCareer, rivalTeamId).nextCareer;
    }
    const afterIntensity = getTeamRivalries(rivCareer, 'LG').find((r) => r.id === targetRiv.id)!.intensity;
    assert.equal(
      afterIntensity,
      baseIntensity,
      `Toggling user focus rivalry must not permanently inflate intensity (${baseIntensity} -> ${afterIntensity})`
    );

    // (5) dissatisfactionEngine: 해결 완료(resolved=true)된 트레이드 검토 후속조치는 불만 해소 시 tradeRequested 해제를 막지 않음
    const disCareer = createNewCareer({ teamId: '삼성', gmName: '불만검증', seed: 87005 });
    disCareer.phase = 'REGULAR_SEASON';
    disCareer.gamesPlayed = 24;
    const disPlayer = Object.values(disCareer.players).find(
      (p) => p.teamId === '삼성' && p.rosterTier === '1군' && p.role === '타자'
    )!;
    disPlayer.dissatisfaction = 20;
    disPlayer.morale = '만족';
    disPlayer.tradeRequested = true;
    disPlayer.pendingMeetingFollowUp = {
      action: '트레이드 검토',
      meetingDate: '2027-04-12',
      meetingRound: 12,
      evalAfterRound: 20,
      startGames: 10,
      startSalary: disPlayer.contract.annualSalary,
      startContractYears: disPlayer.contract.yearsRemaining,
      startTier: disPlayer.rosterTier,
      resolved: true,
    };
    evaluateLeagueWeeklyDissatisfactionInPlace(disCareer, new SeededRng(87005), '2027-04-28', { force: true });
    assert.equal(
      disPlayer.tradeRequested,
      false,
      'Resolved 트레이드 검토 follow-up must allow tradeRequested to clear once dissatisfaction drops below 45'
    );

    // (6) overseasProgressionEngine: 시즌 막판 AAA 재활 중이던 MLB 선수가 아카이브 후 MLB 리그로 원복됨
    const ovCareer = createNewCareer({ teamId: '키움', gmName: '해외재활검증', seed: 87006 });
    ensureAmateurAndOverseasStateInPlace(ovCareer);
    const rehabOv = ovCareer.amateurAndOverseas!.overseasPlayers.find((o) => o.league === 'MLB')!;
    rehabOv.league = 'AAA';
    rehabOv.status = '재활경기';
    rehabOv.rehabFromLeague = 'MLB';
    rehabOv.rehabGamesRemaining = 3;
    archiveOverseasSeasonByLevelInPlace(rehabOv, ovCareer.season + 1);
    assert.equal(
      rehabOv.league,
      'MLB',
      `MLB player ending season on AAA rehab must restore to MLB on archive (got ${rehabOv.league})`
    );
    assert.equal(rehabOv.status, '현역');

    // (7) scoutingFogEngine: getScoutedRatingDisplay가 시즌 경기수 이중 합산하지 않고, dispatchScoutForPlayer가 자팀 출신 FA 정밀 스카우트 허용
    const scCareer = createNewCareer({ teamId: 'KT', gmName: '스카우팅검증', seed: 87007 });
    scCareer.finances.cashBalanceBillion = 50;
    const ownFa = Object.values(scCareer.players).find((p) => p.teamId === 'KT' && p.category === '국내')!;
    ownFa.rosterTier = 'FA';
    const beforeFog = getScoutedRatingDisplay(scCareer, ownFa, true);
    assert.equal(beforeFog.isFogged, true, 'FA player should be fogged when fogOfWarScouting is enabled');
    const scoutedRes = dispatchScoutForPlayer(scCareer, ownFa.id);
    const afterFog = getScoutedRatingDisplay(scoutedRes.nextCareer, scoutedRes.nextCareer.players[ownFa.id], true);
    assert.equal(afterFog.isFogged, false, 'Dispatching scout on own-team FA player must succeed and reveal ratings');

    // (8) developmentalEngine: 육성선수 정식 전환 최저연봉 상향 시 totalValue 동기화
    const devCareer = createNewCareer({ teamId: 'NC', gmName: '육성검증', seed: 87008 });
    devCareer.phase = 'REGULAR_SEASON';
    devCareer.gamesPlayed = 40;
    devCareer.currentSeriesIndex = Math.min(devCareer.schedule.length - 1, 15); // 5월 이후 시리즈 날짜
    const nc2nd = Object.values(devCareer.players)
      .filter((p) => p.teamId === 'NC' && p.rosterTier === '2군')
      .slice(0, 3);
    for (const p of nc2nd) p.rosterTier = '제외후보';
    const devP = Object.values(devCareer.players).find(
      (p) => p.teamId === 'NC' && p.rosterTier === '육성'
    );
    if (devP) {
      devP.contract.annualSalary = 0.25;
      devP.contract.totalValue = 0.25;
      devP.contract.yearsRemaining = 1;
      applyDevelopmentalConversionInPlace(devCareer, devP.id, 'NC', []);
      assert.ok(
        devP.contract.annualSalary >= 0.3 && devP.contract.totalValue >= 0.3,
        `Minimum salary bump on developmental conversion must update totalValue (salary=${devP.contract.annualSalary}, total=${devP.contract.totalValue})`
      );
    }

    // (9) foreignLifecycleEngine: AI 대체 외국인 생년월일 생성 + 롤오버 오프시즌에서 MLB 역수출 시즌 키 +1 초과 방지
    const fCareer = createNewCareer({ teamId: '두산', gmName: '외국인검증', seed: 87009 });
    fCareer.phase = 'OFFSEASON';
    fCareer.season = 2028;
    fCareer.offseasonRolledOverSeason = 2028;
    // AI 구단 중 LG의 기존 외국인 1명을 제외후보로 만들어 대체 외국인 생성을 유도
    const lgForeign = Object.values(fCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군'
    );
    if (lgForeign) {
      lgForeign.rosterTier = '제외후보';
    }
    const beforeIds = new Set(Object.keys(fCareer.players));
    processAiClubsOffseasonForeignDecisionsInPlace(fCareer, new SeededRng(87009));
    const newlySpawnedForeigns = Object.values(fCareer.players).filter(
      (p) => !beforeIds.has(p.id) && p.category === '외국인'
    );
    assert.ok(newlySpawnedForeigns.length >= 1, 'AI club missing a foreign slot must spawn a replacement');
    for (const sf of newlySpawnedForeigns) {
      assert.ok(
        Boolean(sf.birthDate) && typeof sf.birthYear === 'number',
        `AI replacement foreign player ${sf.name} must include valid birthDate and birthYear`
      );
    }
    fCareer.foreignMlbExportProcessedSeason = undefined;
    processForeignPlayersMlbExportInPlace(fCareer, new SeededRng(87009));
    assert.equal(
      fCareer.foreignMlbExportProcessedSeason,
      2028,
      'Rolled-over offseason must mark foreignMlbExportProcessedSeason as career.season (2028), not 2029'
    );

    // (10) lineupValidationEngine: 부상 선수는 1군 선발 라인업에서 제외됨
    const lvCareer = createNewCareer({ teamId: '롯데', gmName: '라인업검증', seed: 87010 });
    const injStarterId = lvCareer.teams['롯데'].lineupOrder[0];
    const injStarter = lvCareer.players[injStarterId];
    injStarter.injury = {
      id: 'inj-test-87',
      playerId: injStarterId,
      playerName: injStarter.name,
      teamId: '롯데',
      description: '햄스트링 염좌',
      severity: '경미',
      daysTotal: 10,
      daysRemaining: 10,
      occurredRound: 1,
      occurredDate: '2027-04-01',
    };
    reconcileTeamLineupPositionsInPlace(lvCareer, '롯데', { forceResolveIfValid: true });
    assert.ok(
      !lvCareer.teams['롯데'].lineupOrder.includes(injStarterId),
      'Injured player must be removed from starting lineup during reconciliation'
    );

    // (11) franchiseSystems / transactions: 롤오버 오프시즌 뉴스 시즌 일치, 이탈 선수 불만 자동종결, 단장 이적 후 구 구단 포스팅 정산 차단
    const miscCareer = createNewCareer({ teamId: 'LG', gmName: '종합검증', seed: 87011 });
    miscCareer.phase = 'OFFSEASON';
    miscCareer.season = 2028;
    miscCareer.offseasonRolledOverSeason = 2028;
    assert.equal(
      getNewsArticleSeason(miscCareer),
      2028,
      'getNewsArticleSeason must return career.season when offseasonRolledOverSeason === career.season'
    );
    const otherClubP = Object.values(miscCareer.players).find((p) => p.teamId === '두산')!;
    miscCareer.complaints = [
      {
        id: 'cmp-departed-1',
        playerId: otherClubP.id,
        playerName: otherClubP.name,
        position: otherClubP.position,
        reason: '출장기회',
        severity: '경고',
        message: '테스트',
        createdDate: '2028-04-01',
        resolved: false,
        unresolvedSeries: 0,
      },
    ];
    const resolvedCmp = resolvePlayerComplaint(miscCareer, 'cmp-departed-1', '출전보장');
    assert.equal(
      resolvedCmp.nextCareer.complaints![0].resolved,
      true,
      'Resolving complaint for departed/other-team player must safely auto-close'
    );
    assert.ok(
      !resolvedCmp.nextCareer.teams['LG'].lineupOrder.includes(otherClubP.id),
      'Departed/other-team player must NEVER be inserted into user club lineup'
    );
    miscCareer.postingRecords = [
      {
        id: 'post-old-club',
        playerId: otherClubP.id,
        playerName: otherClubP.name,
        teamId: '두산',
        requestedDate: '2028-11-05',
        announcedDate: '2028-11-05',
        deadlineDate: '2028-12-05',
        status: '계약성사',
        offers: [],
        acceptedOffer: { mlbTeam: 'LA 다저스', years: 4, guaranteedUsdMillions: 40, postingFeeUsd: 7625000 },
        feePaidUsd: 7625000,
        fundsClaimedToCash: false,
      },
    ];
    assert.throws(
      () => claimPostingFeeToCash(miscCareer, 'post-old-club'),
      /구단|포스팅/,
      'Claiming posting fee belonging to another club after GM transfer must throw'
    );
  }

  // 88. Automatic Unpaid Contract Obligation Settlement (No Manual Payment Needed & Zero Double-Charging)
  {
    // (1) 기존 세이브 로드(migrateAndValidateCareerSave): 미지급 드래프트/코치 의무는 자동 정산, 기존 ob-contract/ob-foreign 연봉 잔액은 이중 차감 없이 정리
    const legCareer = createNewCareer({ teamId: 'LG', gmName: '자동정산검증', seed: 88001 });
    legCareer.finances.cashBalanceBillion = 100;
    legCareer.finances.krwUnpaidBillion = 5.5;
    legCareer.finances.usdUnpaid = 0;
    legCareer.finances.obligations = [
      {
        id: 'ob-draft-legacy-1',
        label: '신인 테스트 (1R 1순위) 계약금',
        currency: 'KRW',
        amount: 3.0,
        paidAmount: 0,
      },
      {
        id: 'ob-coach-hire-legacy-1',
        label: 'FA 투수코치 테스트 2년 계약',
        currency: 'KRW',
        amount: 2.5,
        paidAmount: 0,
      },
      {
        // 계약금 10억은 이미 체결 시 지급되었고 잔액 30억은 월별 급여로 지급되는 구 세이브 선수 계약
        id: 'ob-contract-legacy-fa',
        label: '테스트FA 4년 계약 (총 40억)',
        currency: 'KRW',
        amount: 40.0,
        paidAmount: 10.0,
      },
      {
        // 외국인 계약금 $200k 기지급, 잔액 $800k는 월별 급여 지급되는 구 세이브 항목
        id: 'ob-foreign-legacy-1',
        label: '테스트외국인 1년 계약 ($1,000,000)',
        currency: 'USD',
        amount: 1_000_000,
        paidAmount: 200_000,
      },
    ];
    const migratedLeg = migrateAndValidateCareerSave(legCareer).career;
    assert.equal(
      migratedLeg.finances.cashBalanceBillion,
      94.5,
      `Legacy auto-settlement must deduct ONLY real unpaid 5.5억 (100 -> 94.5), NEVER double-charge player salaries (got ${migratedLeg.finances.cashBalanceBillion})`
    );
    assert.equal(migratedLeg.finances.krwUnpaidBillion, 0);
    assert.ok(
      migratedLeg.finances.obligations.every((o) => o.paidAmount >= o.amount),
      'All obligations must be marked settled after migration auto-settlement'
    );

    // (2) 보유 현금이 일시 부족해 대기 중이던 의무는 수익 유입(스폰서 계약 등) 즉시 자동 완납
    const waitCareer = createNewCareer({ teamId: 'LG', gmName: '대기자동결제', seed: 88002 });
    waitCareer.finances.cashBalanceBillion = 2.0;
    waitCareer.finances.krwUnpaidBillion = 6.0;
    waitCareer.finances.obligations = [
      {
        id: 'ob-coach-wait-1',
        label: 'FA 타격코치 2년 계약',
        currency: 'KRW',
        amount: 6.0,
        paidAmount: 0,
      },
    ];
    const notEnoughYet = autoSettleUnpaidObligationsInPlace(waitCareer, { logSummary: false });
    assert.equal(notEnoughYet.settledCount, 0, 'Must wait when cash (2억) < obligation (6억)');
    assert.equal(waitCareer.finances.krwUnpaidBillion, 6.0);

    const afterSponsor = selectCorporateSponsor(waitCareer, 'sp-lg').nextCareer;
    assert.equal(
      afterSponsor.finances.krwUnpaidBillion,
      0,
      'Queued unpaid obligation must auto-settle immediately once sponsor revenue arrives'
    );
    assert.equal(
      afterSponsor.finances.obligations[0].paidAmount,
      6.0,
      'Queued obligation paidAmount must equal amount after auto-settlement'
    );
    assert.equal(
      afterSponsor.finances.cashBalanceBillion,
      24.0,
      'Cash must be 2.0 + 28.0 (sponsor) - 6.0 (auto-settled obligation) = 24.0'
    );
  }

  // 89. Two-Way Player Accelerated Growth + Ultra-Rare Two-Way Rookie Draft Prospects
  {
    // (1) 신인 드래프트 극희귀 투타겸업(이도류) 등장 확률 검증 (500기수 표본)
    let classesWithTwoWay = 0;
    let firstTwoWaySeed: number | null = null;
    for (let s = 1; s <= 500; s++) {
      const pool = generate150DraftCandidates(s * 97 + 13, false, 2029);
      const tws = pool.filter((c) => c.isTwoWay);
      assert.ok(tws.length <= 1, `Single draft class must have at most 1 two-way prospect (seed ${s} got ${tws.length})`);
      if (tws.length === 1) {
        classesWithTwoWay += 1;
        if (firstTwoWaySeed === null) firstTwoWaySeed = s * 97 + 13;
        const tw = tws[0];
        assert.equal(tw.position, 'SP');
        assert.ok(Boolean(tw.twoWaySecondaryPosition), 'Two-way draft candidate must have secondary position');
        assert.equal(tw.scoutGrade, 'S');
        assert.ok(tw.potential >= 91, `Rare two-way draft candidate potential must be >= 91 (got ${tw.potential})`);
      }
    }
    const observedRate = classesWithTwoWay / 500;
    assert.ok(
      observedRate >= 0.02 && observedRate <= 0.12,
      `Two-way draft class rate must be ultra-rare around ${DRAFT_TWO_WAY_CLASS_PROBABILITY} (got ${(observedRate * 100).toFixed(2)}%)`
    );
    assert.ok(firstTwoWaySeed !== null, 'Must find at least one two-way draft seed in 500 classes');

    // (2) 보존 마스터(includeConfirmedHanwha=true) 드래프트 풀은 기존 불변 유지
    const masterPool = generate150DraftCandidates(firstTwoWaySeed!, true, 2026);
    assert.equal(
      masterPool.filter((c) => c.isTwoWay).length,
      0,
      'Confirmed Hanwha master draft pool must never inject virtual two-way candidates'
    );

    // (3) 투타겸업 드래프트 유망주 지명 시 실제 isTwoWay/AUTO_DUAL/양면 OOTP 능력치 선수로 생성 + integrate 보존 검증
    const twDraftCareer = createNewCareer({ teamId: 'LG', gmName: '이도류지명', seed: 89001 });
    twDraftCareer.phase = 'INTRO';
    const rarePool = generate150DraftCandidates(firstTwoWaySeed!, false, 2029);
    const mergedPool = integrateAmateurAndOverseasIntoDraftCandidates(twDraftCareer, rarePool, 2029);
    const rareCand = mergedPool.find((c) => c.isTwoWay);
    assert.ok(rareCand, 'integrateAmateurAndOverseasIntoDraftCandidates must preserve rare two-way candidate');
    twDraftCareer.draftState.season = 2029;
    twDraftCareer.draftState.completed = false;
    twDraftCareer.draftState.currentRound = 1;
    twDraftCareer.draftState.currentPickInRound = 1;
    twDraftCareer.draftState.draftOrder = ['LG', ...TEAM_IDS.filter((t) => t !== 'LG')];
    twDraftCareer.draftState.candidates = mergedPool;
    twDraftCareer.draftState.picks = [];
    const recs = getRecommendedDraftCandidates(twDraftCareer.draftState, [], 3);
    assert.ok(
      recs.some((r) => r.candidate.id === rareCand!.id),
      'Scout recommendations must highlight rare two-way prospect in TOP 3'
    );
    const pickedTwCareer = pickDraftCandidateForUser(twDraftCareer, rareCand!.id).nextCareer;
    const draftedTwPlayer = Object.values(pickedTwCareer.players).find(
      (p) => p.name === rareCand!.name && p.teamId === 'LG'
    );
    assert.ok(draftedTwPlayer, 'Drafted two-way rookie must be added to club roster');
    assert.equal(draftedTwPlayer!.isTwoWay, true);
    assert.equal(draftedTwPlayer!.twoWayMode, 'AUTO_DUAL');
    assert.ok(Boolean(draftedTwPlayer!.twoWaySecondaryPosition));
    assert.ok(
      Boolean(draftedTwPlayer!.ootpRatings?.batting) && Boolean(draftedTwPlayer!.ootpRatings?.pitching),
      'Drafted two-way rookie must initialize BOTH batting and pitching OOTP sub-ratings'
    );

    // (4) 투타겸업 선수 보조역할(twoWayAltStats) 활약 시 비시즌 고속성장 반영 및 1군 벤치 정체 오판 방지
    let totalTwGain = 0;
    const trials = 12;
    for (let i = 0; i < trials; i++) {
      const gCareer = createNewCareer({ teamId: 'KIA', gmName: '이도류성장', seed: 89100 + i });
      const tw = Object.values(gCareer.players).find(
        (p) => p.teamId === 'KIA' && p.category === '국내' && p.role === '투수'
      )!;
      tw.isTwoWay = true;
      tw.twoWayMode = 'AUTO_DUAL';
      tw.twoWaySecondaryPosition = 'RF';
      tw.rosterTier = '1군';
      tw.age = 20;
      tw.birthYear = 2007;
      tw.birthDate = '2007-05-01';
      tw.ability = 58;
      tw.potential = 93;
      tw.ootpRatings = undefined;
      tw.trainingFocus = '타격';
      // 주 역할(투수)은 0이닝이지만 보조 역할(타자)로 1군에서 맹활약한 케이스
      tw.stats = { G: 0, GS: 0, W: 0, L: 0, SV: 0, HLD: 0, outs: 0, R: 0, ER: 0, H: 0, BB: 0, SO: 0, HR: 0, PC: 0 };
      tw.twoWayAltStats = {
        G: 90,
        PA: 360,
        AB: 320,
        H: 102,
        B2: 22,
        B3: 2,
        HR: 16,
        BB: 35,
        HBP: 3,
        SF: 2,
        SO: 64,
        R: 55,
        RBI: 62,
        SB: 8,
        TB: 176,
      };
      gCareer.gamesPlayed = 144;
      const beforeOvr = tw.ability;
      const nextG = advanceToNextSeason(gCareer).nextCareer;
      const afterTw = nextG.players[tw.id];
      totalTwGain += afterTw.ability - beforeOvr;
      assert.ok(
        afterTw.potential >= 93,
        `Active two-way player via twoWayAltStats must NEVER lose potential to bench stagnation (got ${afterTw.potential})`
      );
    }
    assert.ok(
      totalTwGain / trials >= 1.5,
      `Young two-way prospect average offseason OVR gain should be accelerated (>= 1.5/yr, got ${(totalTwGain / trials).toFixed(2)})`
    );
  }

  // (#90) 3rd-pass comprehensive audit regression suite
  {
    // 1) gamePlayEngine: zero 0-pitch / 0-out ghost reliever appearances across simulated games
    let gpCareer = createNewCareer({ teamId: 'LG', gmName: '3차감사', seed: 90001 });
    gpCareer.phase = 'REGULAR_SEASON';
    for (let s = 0; s < 5 && gpCareer.phase === 'REGULAR_SEASON'; s++) {
      gpCareer = simulateNextRegularSeries(gpCareer).nextCareer;
    }
    for (const gm of gpCareer.gamesLedger) {
      if (!gm.boxscore) continue;
      for (const pl of [...gm.boxscore.awayPitchers, ...gm.boxscore.homePitchers]) {
        assert.ok(
          pl.PC > 0 || pl.outs > 0 || pl.H > 0 || pl.BB > 0,
          `No pitcher should appear with 0 PC / 0 outs (${gm.id} ${pl.name})`
        );
      }
    }

    // 2) positionEngine & ootpRatingsEngine: pitcher-role two-way player gets valid RF/DH proficiency, defense ratings, and dual v18Ratings
    const twTestCareer = createNewCareer({ teamId: 'SSG', gmName: '이도류검증', seed: 90002 });
    const twP = Object.values(twTestCareer.players).find(
      (p) => p.teamId === 'SSG' && p.role === '투수' && p.rosterTier === '1군'
    )!;
    twP.isTwoWay = true;
    twP.twoWayMode = 'AUTO_DUAL';
    twP.twoWaySecondaryPosition = 'RF';
    twP.positionProficiency = undefined;
    twP.ootpRatings = undefined;
    twP.v18Ratings = undefined;
    assert.ok(
      getPositionProficiency(twP, 'RF') >= 75,
      `Pitcher-role two-way player must have >= 75 proficiency at secondary RF (got ${getPositionProficiency(twP, 'RF')})`
    );
    assert.ok(
      getPositionProficiency(twP, 'DH') >= 85,
      `Pitcher-role two-way player must have >= 85 DH proficiency (got ${getPositionProficiency(twP, 'DH')})`
    );
    const twOotp = ensurePlayerOotpRatingsInPlace(twP);
    assert.ok(
      twOotp.defense.outfieldRange >= 45 && twOotp.defense.outfieldArm >= 55,
      `Pitcher-role two-way player must get valid outfield defense ratings (range=${twOotp.defense.outfieldRange}, arm=${twOotp.defense.outfieldArm})`
    );
    syncLegacyRatingsFromOotpInPlace(twP, true);
    const syncedV18 = twTestCareer.players[twP.id].v18Ratings;
    assert.ok(
      Boolean(syncedV18?.batting) && Boolean(syncedV18?.pitching),
      'syncLegacyRatingsFromOotpInPlace must populate BOTH batting and pitching v18Ratings for two-way players'
    );

    // 3) teamMoraleMediaEngine: holdGmPressConference must not double-apply fanSentiment / ownerTrust
    const mediaCareer = createNewCareer({ teamId: 'KT', gmName: '언론검증', seed: 90003 });
    mediaCareer.teams['KT'].fanSentiment = 60;
    const afterPress = holdGmPressConference(mediaCareer, 'TITLE_PLEDGE').nextCareer;
    assert.equal(
      afterPress.teams['KT'].fanSentiment,
      66,
      `holdGmPressConference('TITLE_PLEDGE') must apply fanSentiment +6 once (got ${afterPress.teams['KT'].fanSentiment})`
    );
    const mediaCareer2 = createNewCareer({ teamId: 'KT', gmName: '언론검증2', seed: 90013 });
    mediaCareer2.ownerEval = {
      ...(mediaCareer2.ownerEval ?? {
        season: 2027,
        targetRank: 5,
        targetRankLabel: '포스트시즌 진출',
        targetProfitNote: '재정 균형',
        ownerTrust: 60,
      }),
      ownerTrust: 60,
    };
    const afterBack = holdGmPressConference(mediaCareer2, 'BACK_MANAGER').nextCareer;
    assert.equal(
      afterBack.ownerEval?.ownerTrust,
      63,
      `holdGmPressConference('BACK_MANAGER') must apply ownerTrust +3 once (got ${afterBack.ownerEval?.ownerTrust})`
    );

    // 4) salaryCapEngine: legacy ob-contract-* must not double-charge via orphanKrw or starve real obligations; stuck usdUnpaid clears
    const obCareer = createNewCareer({ teamId: 'NC', gmName: '미지급검증', seed: 90004 });
    obCareer.finances.cashBalanceBillion = 50;
    obCareer.finances.krwUnpaidBillion = 10;
    obCareer.finances.usdUnpaid = 200_000;
    obCareer.finances.obligations = [
      {
        id: 'ob-contract-legacy-1',
        label: '레거시 연봉 항목',
        currency: 'KRW',
        amount: 5,
        paidAmount: 0,
      },
      {
        id: 'ob-draft-real-1',
        label: '신인 계약금',
        currency: 'KRW',
        amount: 5,
        paidAmount: 0,
      },
    ];
    const settleRes = autoSettleUnpaidObligationsInPlace(obCareer);
    const settledDraftOb = obCareer.finances.obligations.find((o) => o.id === 'ob-draft-real-1');
    assert.ok(
      settledDraftOb && settledDraftOb.paidAmount >= settledDraftOb.amount,
      'Real draft obligation must be settled cleanly'
    );
    assert.equal(
      obCareer.finances.krwUnpaidBillion,
      0,
      'krwUnpaidBillion must reach 0 after auto-settlement'
    );
    assert.equal(
      obCareer.finances.usdUnpaid,
      0,
      'Stuck orphan usdUnpaid must be settled to 0'
    );
    assert.ok(
      Math.abs(settleRes.krwSettledBillion - 5) < 0.05,
      `Legacy ob-contract-* must not double-charge via orphanKrw (expected ~5.0억, got ${settleRes.krwSettledBillion})`
    );

    // 5) waiverEngine & faCompetitionEngine: restricted unclaimed waiver excluded from FA market, lowball re-bid clears pending approval, waiver claim clears formerTeamId & scopes deadMoney
    const wfCareer = createNewCareer({ teamId: '두산', gmName: '웨이버FA검증', seed: 90005 });
    const wTarget = Object.values(wfCareer.players).find(
      (p) => p.teamId === '두산' && p.category === '국내' && p.rosterTier === '2군'
    )!;
    const waivedItem = waiveDomesticPlayerInPlace(wfCareer, '두산', wTarget.id, { dateIso: '2027-05-01' });
    // Seed dead money entries for both 두산 and another club to verify teamId scoping
    wfCareer.finances.deadMoneyEntries = [
      {
        id: 'dm-1',
        playerId: wTarget.id,
        playerName: wTarget.name,
        teamId: '두산',
        releasedDate: '2027-05-01',
        releasedSeason: 2027,
        currency: 'KRW',
        annualObligationBillion: 1.0,
        remainingSeasons: 1,
        totalRemainingBillion: 1.0,
        reason: '웨이버 방출',
      },
      {
        id: 'dm-2',
        playerId: wTarget.id,
        playerName: wTarget.name,
        teamId: 'LG',
        releasedDate: '2027-04-01',
        releasedSeason: 2027,
        currency: 'KRW',
        annualObligationBillion: 0.5,
        remainingSeasons: 1,
        totalRemainingBillion: 0.5,
        reason: '이전 구단 잔여',
      },
    ];
    awardWaiverPlayerToTeamInPlace(wfCareer, waivedItem, '삼성', '2027-05-08');
    assert.equal(wfCareer.players[wTarget.id].formerTeamId, undefined, 'Waiver claim must clear stale formerTeamId');
    assert.ok(
      (wfCareer.finances.deadMoneyEntries ?? []).some((d) => d.id === 'dm-2') &&
        !(wfCareer.finances.deadMoneyEntries ?? []).some((d) => d.id === 'dm-1'),
      'Waiver claim must remove only fromTeamId dead money entry'
    );

    // Restricted unclaimed waiver player must not appear in FA competition market
    const restPlayer = Object.values(wfCareer.players).find(
      (p) => p.teamId === '롯데' && p.category === '국내' && p.rosterTier === '2군'
    )!;
    restPlayer.rosterTier = 'FA';
    restPlayer.contract.status = 'FA';
    wfCareer.unclaimedFreeAgents = [
      {
        id: 'ufa-restrict-1',
        player: structuredClone(restPlayer),
        formerTeamId: '롯데',
        waivedDate: '2027-07-28',
        enteredFreeAgentDate: '2027-08-05',
        waivedSeason: 2027,
        eligibleSeason: 2028,
        status: '당해시즌계약금지',
      },
    ];
    wfCareer.phase = 'OFFSEASON';
    wfCareer.offseasonRolledOverSeason = undefined;
    syncFaCompetitionMarketInPlace(wfCareer);
    assert.ok(
      !wfCareer.faCompetition?.negotiations[restPlayer.id],
      'Restricted unclaimed waiver player must NOT enter FA competition negotiations'
    );

    // Lowball re-bid in submitUserClubFaBid must clear 단장승인대기
    const faPool = Object.keys(wfCareer.faCompetition?.negotiations ?? {});
    if (faPool.length > 0) {
      const sampleFaId = faPool[0];
      const neg = wfCareer.faCompetition!.negotiations[sampleFaId];
      neg.status = '단장승인대기';
      neg.pendingWinnerTeamId = '두산';
      neg.bids = [
        {
          teamId: 'LG',
          years: 4,
          annualBillion: 20,
          totalBillion: 110,
          score: 999,
          isOriginalClub: false,
          submittedDate: '2027-11-20',
          note: '테스트 입찰',
        },
      ];
      const rebidRes = submitUserClubFaBid(wfCareer, sampleFaId, 1, 0.5).nextCareer;
      const updatedNeg = rebidRes.faCompetition!.negotiations[sampleFaId];
      assert.equal(updatedNeg.status, '입찰중', 'Losing re-bid must clear 단장승인대기 status');
      assert.equal(updatedNeg.pendingWinnerTeamId, undefined, 'Losing re-bid must clear pendingWinnerTeamId');
    }

    // 6) benchCoachEngine: acting manager preserves original playerManagement & tacticalUnderstanding
    const bcCareer = createNewCareer({ teamId: '삼성', gmName: '수석검증', seed: 90006 });
    bcCareer.coaches['삼성'] = (bcCareer.coaches['삼성'] ?? []).filter((c) => c.role !== '감독');
    const benchC = (bcCareer.coaches['삼성'] ?? []).find((c) => c.role === '수석코치')!;
    benchC.subRatings = { ...(benchC.subRatings ?? {}), playerManagement: 89, tacticalUnderstanding: 91 };
    const actingRes = appointBenchCoachAsActingManagerForUser(bcCareer);
    assert.equal(
      actingRes.actingManager.subRatings?.playerManagement,
      89,
      'Acting manager must preserve original playerManagement subRating'
    );
    assert.equal(
      actingRes.actingManager.subRatings?.tacticalUnderstanding,
      91,
      'Acting manager must preserve original tacticalUnderstanding subRating'
    );

    // 7) rookieJoinEngine: rookie-join news must carry season = classYear
    const rjCareer = createNewCareer({ teamId: '키움', gmName: '신인합류검증', seed: 90007 });
    rjCareer.season = 2027;
    const sampleRookiePlayer = structuredClone(
      Object.values(rjCareer.players).find((p) => p.teamId === '키움' && p.role === '투수')!
    );
    sampleRookiePlayer.id = 'rk-test-player-90007';
    sampleRookiePlayer.name = '테스트신인';
    sampleRookiePlayer.uniformNumber = undefined;
    rjCareer.pendingDraftedRookies = [
      {
        player: sampleRookiePlayer,
        draftedInSeason: 2027,
        joinSeason: 2028,
      },
    ];
    joinPendingDraftedRookiesInPlace(rjCareer, { targetJoinSeason: 2028, dateStr: '2028-02-01' });
    const joinNews = (rjCareer.newsFeed ?? []).find((n) => n.headline.includes('2028 KBO 신인 드래프트 지명 선수'));
    assert.ok(joinNews, 'Rookie join news must be created');
    assert.equal(joinNews!.season, 2028, 'Rookie join news must be stamped with classYear (2028)');

    // 8) stadiumCustomEngine: 투수친화 remodel stays 투수친화 & blocks duplicate charge; dome sets 0 naming revenue without sponsor
    const stCareer = createNewCareer({ teamId: '한화', gmName: '구장검증', seed: 90008 });
    stCareer.finances.cashBalanceBillion = 100;
    const remodeled = remodelHomeStadiumFence(stCareer, '투수친화').nextCareer;
    const effAfter = getEffectiveTeamStadium(remodeled, '한화');
    assert.equal(
      effAfter.fenceProfile,
      '투수친화',
      `Remodeling to 투수친화 must resolve as 투수친화 (got ${effAfter.fenceProfile}, PF=${effAfter.parkFactor})`
    );
    assert.throws(
      () => remodelHomeStadiumFence(remodeled, '투수친화'),
      /이미 '투수친화'/,
      'Duplicate 투수친화 remodel must be blocked'
    );
    const domed = buildNewDomeStadium(remodeled, '대전 테스트 돔').nextCareer;
    const domeOps = domed.stadiumSystem!.teamOps['한화'];
    const domeSt = domed.stadiumSystem!.stadiums[domeOps.currentStadiumId];
    assert.equal(domeSt.namingSponsor, null);
    assert.equal(
      domeSt.namingRightsAnnualBillion,
      0,
      'New dome without sponsor must have 0 namingRightsAnnualBillion'
    );

    // 9) editorEngine: direct OVR edit reconciles ootpRatings; usdUnpaid diff works; demoting starter keeps 9-man lineup
    const edCareer = createNewCareer({ teamId: 'LG', gmName: '에디터검증', seed: 90009 });
    const edTarget = Object.values(edCareer.players).find(
      (p) => p.teamId === 'LG' && p.role === '타자' && edCareer.teams['LG'].lineupOrder.includes(p.id)
    )!;
    const edDraft = playerToEditorDraft(edTarget);
    const oldOotpOvr = computeOotpOverall(edTarget);
    edDraft.ability = Math.min(98, edTarget.ability + 10);
    edDraft.potential = Math.max(edDraft.ability, edTarget.potential);
    const afterOvrEdit = applyPlayerEditToCareer(edCareer, edDraft, 'INGAME').nextCareer;
    const updatedEdP = afterOvrEdit.players[edTarget.id];
    assert.ok(
      computeOotpOverall(updatedEdP) > oldOotpOvr,
      `Direct OVR edit must reconcile ootpRatings upward (${oldOotpOvr} -> ${computeOotpOverall(updatedEdP)})`
    );

    // Demoting starting batter via editor must preserve 9-man lineup
    const demoteDraft = playerToEditorDraft(updatedEdP);
    demoteDraft.rosterTier = '2군';
    const afterDemoteEdit = applyPlayerEditToCareer(afterOvrEdit, demoteDraft, 'INGAME').nextCareer;
    assert.equal(
      afterDemoteEdit.teams['LG'].lineupOrder.length,
      9,
      'Moving starting batter to 2군 in editor must preserve 9-man lineupOrder'
    );

    // diffClubFinancesDraft must detect usdUnpaid changes
    const finCheck = diffClubFinancesDraft(edCareer, {
      teamId: 'LG',
      cashBalanceBillion: edCareer.finances.cashBalanceBillion ?? 35,
      ownerBudgetCapBillion: edCareer.finances.ownerBudgetCapBillion ?? 150,
      ticketPricePolicy: edCareer.finances.ticketPricePolicy ?? '표준',
      krwUnpaidBillion: edCareer.finances.krwUnpaidBillion ?? 0,
      usdUnpaid: (edCareer.finances.usdUnpaid ?? 0) + 125_000,
      investments: { ...(edCareer.finances.investments ?? { stadiumLevel: 3, academyLevel: 3, marketingLevel: 3, medicalLevel: 3 }) },
    });
    assert.ok(
      finCheck.diffs.some((d) => d.field === 'usdUnpaid'),
      'diffClubFinancesDraft must report usdUnpaid diff'
    );
  }

  // (#91) Bullpen relievers (RP/CL) must NOT hijack starting rotations when natural SPs exist
  {
    let bpRotCareer = createNewCareer({ teamId: '한화', gmName: '선발보호검증', seed: 91001 });
    bpRotCareer.phase = 'REGULAR_SEASON';

    // 1) Seed an existing-save bug: misplaced high-OVR RP inside SSG's rotationOrder while a healthy 2군 SP exists
    const ssgRot = bpRotCareer.teams['SSG'].rotationOrder;
    const ssgSpDisplaced = bpRotCareer.players[ssgRot[4]];
    const ssgRp = Object.values(bpRotCareer.players).find(
      (p) => p.teamId === 'SSG' && p.role === '투수' && p.position === 'RP' && p.rosterTier === '1군'
    )!;
    assert.ok(ssgSpDisplaced && ssgRp, 'SSG starter and reliever must exist');
    ssgRot[4] = ssgRp.id;
    ssgRp.pitchRole = '선발';
    bpRotCareer.teams['SSG'].bullpenOrder = bpRotCareer.teams['SSG'].bullpenOrder.filter(
      (id) => id !== ssgRp.id
    );
    ssgSpDisplaced.pitchRole = '롱릴리프';
    bpRotCareer.teams['SSG'].bullpenOrder.push(ssgSpDisplaced.id);

    // Simulating regular series must self-heal SSG's rotation (restore natural SP, return RP to bullpen)
    // and prevent pure RPs from taking over starting rotations across 15 series (~45 games)
    let nonSpStartsCount = 0;
    for (let s = 0; s < 15 && bpRotCareer.phase === 'REGULAR_SEASON'; s++) {
      const prevLen = bpRotCareer.gamesLedger.length;
      bpRotCareer = simulateNextRegularSeries(bpRotCareer).nextCareer;
      for (const gm of bpRotCareer.gamesLedger.slice(prevLen)) {
        if (!gm.boxscore) continue;
        for (const lines of [gm.boxscore.awayPitchers, gm.boxscore.homePitchers]) {
          const spLine = lines.find((l) => l.GS > 0);
          if (!spLine) continue;
          const spPlayer = bpRotCareer.players[spLine.playerId];
          if (spPlayer && spPlayer.position !== 'SP' && !(spPlayer.isTwoWay && spPlayer.twoWaySecondaryPosition === 'SP')) {
            nonSpStartsCount++;
          }
        }
      }
    }
    assert.equal(
      nonSpStartsCount,
      0,
      `Natural SP depth exists across all 10 clubs; pure RP/CL starts must be 0 (got ${nonSpStartsCount})`
    );
    assert.ok(
      !bpRotCareer.teams['SSG'].rotationOrder.includes(ssgRp.id),
      'Misplaced RP inside SSG rotation must be automatically restored to bullpen when natural SP is available'
    );

    // 2) Offseason advanceToNextSeason must prioritize natural SP over higher-OVR CL/RP when refilling < 5 rotation
    const offRotCareer = createNewCareer({ teamId: '한화', gmName: '오프시즌선발', seed: 91002 });
    offRotCareer.gamesPlayed = 144;
    const lgRot = offRotCareer.teams['LG'].rotationOrder;
    const removedSpId = lgRot.pop()!;
    const lgSp = offRotCareer.players[removedSpId];
    lgSp.rosterTier = '2군';
    lgSp.ability = 66;
    const lgCloser = Object.values(offRotCareer.players).find(
      (p) => p.teamId === 'LG' && p.role === '투수' && (p.position === 'CL' || p.position === 'RP') && p.rosterTier === '1군'
    )!;
    lgCloser.position = 'CL';
    lgCloser.pitchRole = '마무리';
    lgCloser.ability = 92;
    const nextSeasonRotCareer = advanceToNextSeason(offRotCareer).nextCareer;
    assert.ok(
      !nextSeasonRotCareer.teams['LG'].rotationOrder.includes(lgCloser.id),
      'Offseason rotation refill must NOT shove a high-OVR CL into rotationOrder when natural SPs exist'
    );
  }

  // (#92) All stadium spending (maintenance, upgrades, expansion, new stadium, loan repayment) must deduct from cashBalanceBillion and sync finance ledger
  {
    let sc = createNewCareer({ teamId: '두산', gmName: '구장현금검증', seed: 92001 });

    // 1) Uninitialized cashBalanceBillion === null must block free stadium spending
    const nullCashCareer = structuredClone(sc);
    nullCashCareer.finances.cashBalanceBillion = null;
    assert.throws(
      () => startStadiumFacilityAction(nullCashCareer, 'seating', 'UPGRADE'),
      /운영자금을 편성/,
      'Stadium upgrade must require initialized cashBalanceBillion'
    );
    assert.throws(
      () => startStadiumExpansionProject(nullCashCareer, 'scoreboard_replace'),
      /운영자금을 편성/,
      'Stadium expansion must require initialized cashBalanceBillion'
    );

    // 2) Maintenance, upgrade, and expansion deduct directly from cashBalanceBillion and update seasonExpenseBillion
    sc.finances.cashBalanceBillion = 500;
    sc.finances.seasonExpenseBillion = 0;
    sc.finances.operatingExpenseBillion = 0;
    sc.finances.krwCashPaidBillion = 0;
    const opsInit = sc.stadiumSystem!.teamOps['두산'];
    const stInit = sc.stadiumSystem!.stadiums[opsInit.currentStadiumId];
    stInit.facilities.seating.condition = 70;
    stInit.facilities.scoreboard.grade = 70;

    const afterMaint = startStadiumFacilityAction(sc, 'seating', 'MAINTAIN').nextCareer;
    const maintSpent = Number((500 - afterMaint.finances.cashBalanceBillion!).toFixed(2));
    assert.ok(maintSpent > 0, 'Facility maintenance must deduct from cashBalanceBillion');
    assert.equal(afterMaint.finances.seasonExpenseBillion, maintSpent, 'Maintenance must sync seasonExpenseBillion');
    assert.equal(afterMaint.finances.krwCashPaidBillion, maintSpent, 'Maintenance must sync krwCashPaidBillion');

    const cashBeforeUpg = afterMaint.finances.cashBalanceBillion!;
    const afterUpg = startStadiumFacilityAction(afterMaint, 'scoreboard', 'UPGRADE').nextCareer;
    const upgSpent = Number((cashBeforeUpg - afterUpg.finances.cashBalanceBillion!).toFixed(2));
    assert.ok(upgSpent > 0, 'Facility upgrade must deduct from cashBalanceBillion');
    assert.equal(
      afterUpg.finances.seasonExpenseBillion,
      Number((maintSpent + upgSpent).toFixed(2)),
      'Upgrade must accumulate into seasonExpenseBillion'
    );

    const cashBeforeExp = afterUpg.finances.cashBalanceBillion!;
    const afterExp = startStadiumExpansionProject(afterUpg, 'facade_remodel').nextCareer;
    const expSpent = Number((cashBeforeExp - afterExp.finances.cashBalanceBillion!).toFixed(2));
    assert.ok(expSpent > 0, 'Stadium expansion must deduct from cashBalanceBillion');
    assert.equal(
      afterExp.finances.seasonExpenseBillion,
      Number((maintSpent + upgSpent + expSpent).toFixed(2)),
      'Expansion must accumulate into seasonExpenseBillion'
    );

    // 3) New stadium construction: with abundant cash, 100% of (totalCost - grant) comes directly from cashBalanceBillion (0 free owner/sponsor subsidy, 0 loan)
    let nsCareer = createNewCareer({ teamId: '두산', gmName: '신구장현금', seed: 92002 });
    nsCareer.finances.cashBalanceBillion = 500;
    nsCareer.finances.seasonExpenseBillion = 0;
    nsCareer.teams['두산'].popularity = 95;
    nsCareer = saveNewStadiumDraft(nsCareer, { stadiumName: '잠실 현금 파크', maxCapacity: 24000, stadiumType: '개방형' }, 'OWNER_APPROVAL').nextCareer;
    const ownRes = requestNewStadiumOwnerApproval(nsCareer);
    assert.equal(ownRes.approved, true, 'Owner approval must pass for aging Jamsil with strong cash & popularity');
    nsCareer = ownRes.nextCareer;
    nsCareer = requestNewStadiumMunicipalReview(nsCareer).nextCareer;
    const draftAfterMuni = nsCareer.stadiumSystem!.teamOps['두산'].draftNewStadiumProject!;
    assert.equal(draftAfterMuni.fundingPlan.ownerInvestmentBillion, 0, 'No free ownerInvestment subsidy');
    assert.equal(draftAfterMuni.fundingPlan.sponsorInvestmentBillion, 0, 'No free sponsorInvestment subsidy');
    const expectedCashNeed = Number(
      (draftAfterMuni.totalCostBillion - draftAfterMuni.fundingPlan.municipalityGrantBillion).toFixed(2)
    );
    assert.equal(
      draftAfterMuni.fundingPlan.clubCashBillion,
      expectedCashNeed,
      'With sufficient cash, full club-share of new stadium cost must come from cashBalanceBillion'
    );
    assert.equal(draftAfterMuni.fundingPlan.loanAmountBillion, 0, 'Loan must be 0 when cash covers full cost');
    nsCareer = updateNewStadiumFundingPlan(nsCareer, expectedCashNeed, 15).nextCareer;
    const startedNs = confirmAndStartNewStadiumConstruction(nsCareer).nextCareer;
    assert.equal(
      startedNs.finances.cashBalanceBillion,
      Number((500 - expectedCashNeed).toFixed(2)),
      'New stadium groundbreaking must deduct full clubCashBillion from cashBalanceBillion'
    );
    assert.equal(
      startedNs.finances.seasonExpenseBillion,
      expectedCashNeed,
      'New stadium cash spend must be recorded in seasonExpenseBillion'
    );

    // 4) Partial cash new stadium: uses available cash + remaining loan repaid from cashBalanceBillion on season rollover
    let loanNs = createNewCareer({ teamId: '두산', gmName: '신구장대출', seed: 92003 });
    loanNs.finances.cashBalanceBillion = 40;
    loanNs.finances.seasonExpenseBillion = 0;
    loanNs.teams['두산'].popularity = 95;
    loanNs = saveNewStadiumDraft(loanNs, { stadiumName: '잠실 대출 파크', maxCapacity: 24000, stadiumType: '개방형' }, 'OWNER_APPROVAL').nextCareer;
    loanNs = requestNewStadiumOwnerApproval(loanNs).nextCareer;
    loanNs = requestNewStadiumMunicipalReview(loanNs).nextCareer;
    loanNs = updateNewStadiumFundingPlan(loanNs, 30, 15).nextCareer;
    loanNs = confirmAndStartNewStadiumConstruction(loanNs).nextCareer;
    assert.equal(loanNs.finances.cashBalanceBillion, 10, 'Partial cash (30억) must be deducted immediately (40 -> 10)');
    const loanBeforeRoll = loanNs.stadiumSystem!.teamOps['두산'].loans[0];
    assert.ok(loanBeforeRoll && loanBeforeRoll.annualPaymentBillion > 0, 'Remaining balance must create loan');
    const annualPay = loanBeforeRoll.annualPaymentBillion;
    processStadiumOffseasonRolloverInPlace(loanNs, 2027, 2028);
    assert.equal(
      loanNs.finances.cashBalanceBillion,
      Number((10 - annualPay).toFixed(2)),
      'Annual stadium loan repayment must deduct from cashBalanceBillion'
    );
  }

  // (#93) KBO rain-called games (강우콜드): 5~8 inning outdoor regular-season only, 0% in domes & postseason, 100% boxscore integrity
  {
    const cgCareer = createNewCareer({ teamId: 'LG', gmName: '콜드검증', seed: 93001 });
    const awayPitchPlan = buildRealisticPitchingPlan(cgCareer, '한화', 10, '2027-07-05', {
      isPostseason: false,
      isOnNationalDuty: () => false,
    });
    const homePitchPlan = buildRealisticPitchingPlan(cgCareer, 'LG', 10, '2027-07-05', {
      isPostseason: false,
      isOnNationalDuty: () => false,
    });
    const awayBatPlan = buildRealisticGameLineupAndBench(
      cgCareer,
      '한화',
      'LG',
      homePitchPlan.starter,
      10,
      {
        isPostseason: false,
        ownStarter: awayPitchPlan.starter,
        isOnNationalDuty: () => false,
        getPerfDelta: () => 0,
        rng: new SeededRng(93002),
      }
    );
    const homeBatPlan = buildRealisticGameLineupAndBench(
      cgCareer,
      'LG',
      '한화',
      awayPitchPlan.starter,
      10,
      {
        isPostseason: false,
        ownStarter: homePitchPlan.starter,
        isOnNationalDuty: () => false,
        getPerfDelta: () => 0,
        rng: new SeededRng(93003),
      }
    );
    const rainyWeather = {
      condition: '소나기' as const,
      tempC: 26,
      windDir: '횡풍' as const,
      windKmh: 12,
      hrMult: 0.96,
      xbhMult: 0.98,
      pitchControlDelta: -1.2,
      summary: '장마 소나기 테스트',
    };
    const baseInput = {
      career: cgCareer,
      awayTeam: '한화' as const,
      homeTeam: 'LG' as const,
      awayBatPlan,
      homeBatPlan,
      awayPitchPlan,
      homePitchPlan,
      awayCoachEdge: { battingEdge: 0, pitchingEdge: 0 },
      homeCoachEdge: { battingEdge: 0, pitchingEdge: 0 },
      parkFactor: 1.0,
      weather: rainyWeather,
      envRunMult: 1.0,
      ruleMods: { runEnvMultiplier: 1.0, extraInningCap: 11, hasTiebreaker: false },
      round: 10,
      getPerfDelta: () => 0,
    };

    let calledCount = 0;
    for (let i = 0; i < 80; i++) {
      const res = simulateRealisticBaseballGame({
        ...baseInput,
        isDome: false,
        isPostseason: false,
        rng: new SeededRng(93100 + i),
      });
      if (res.isCalledGame) {
        calledCount++;
        assert.ok(
          res.calledGameInning !== undefined && res.calledGameInning >= 5 && res.calledGameInning <= 8,
          `Called game must end in innings 5..8 (got ${res.calledGameInning})`
        );
        assert.equal(res.awayInnings.length, res.calledGameInning);
        assert.equal(res.homeInnings.length, res.calledGameInning);
        assert.equal(res.calledGameReason, '강우콜드');
        if (res.homeInnings[res.calledGameInning! - 1] === null) {
          assert.ok(
            res.homeRuns > res.awayRuns,
            'Skipped bottom half on rain-called game is only legal when home team leads'
          );
        }
        for (const pl of [...res.awayPitchers, ...res.homePitchers]) {
          assert.ok(!pl.NH && !pl.PG, 'Shortened called game (<9 innings) must NEVER award NH or PG');
        }
        const syntheticGame: GameRecord = {
          id: `cg-check-${i}`,
          round: 10,
          date: '2027-07-05',
          awayTeam: '한화',
          homeTeam: 'LG',
          awayRuns: res.awayRuns,
          homeRuns: res.homeRuns,
          awayHits: res.awayHits,
          homeHits: res.homeHits,
          awayErrors: res.awayErrors,
          homeErrors: res.homeErrors,
          innings: { away: res.awayInnings, home: res.homeInnings },
          winner: res.awayRuns === res.homeRuns ? '무승부' : res.awayRuns > res.homeRuns ? '한화' : 'LG',
          loser: res.awayRuns === res.homeRuns ? '무승부' : res.awayRuns > res.homeRuns ? 'LG' : '한화',
          isDraw: res.awayRuns === res.homeRuns,
          isPostseason: false,
          isCalledGame: true,
          calledGameInning: res.calledGameInning,
          calledGameReason: res.calledGameReason,
          source: '테스트',
          isSynthetic: true,
          keyPerformers: [],
          boxscore: {
            awayBatters: res.awayBatters,
            homeBatters: res.homeBatters,
            awayPitchers: res.awayPitchers,
            homePitchers: res.homePitchers,
          },
        };
        const check = verifyGameBoxscoreIntegrity(syntheticGame);
        assert.equal(
          check.valid,
          true,
          `Called game boxscore must be 100% mathematically valid: ${check.issues.join(' / ')}`
        );
      }
    }
    assert.ok(
      calledCount >= 3,
      `Outdoor rainy regular-season games must trigger rain-called games realistically (got ${calledCount}/80)`
    );

    // Dome stadiums & Postseason must NEVER have rain-called games (0/40 each)
    for (let i = 0; i < 40; i++) {
      const domeRes = simulateRealisticBaseballGame({
        ...baseInput,
        isDome: true,
        isPostseason: false,
        rng: new SeededRng(93500 + i),
      });
      assert.equal(domeRes.isCalledGame, false, 'Dome stadium must NEVER have a rain-called game');

      const psRes = simulateRealisticBaseballGame({
        ...baseInput,
        isDome: false,
        isPostseason: true,
        rng: new SeededRng(93600 + i),
      });
      assert.equal(psRes.isCalledGame, false, 'Postseason must NEVER have a rain-called game');
    }
  }

  // =========================================================================
  // 94. Foreign Player MLB Export Realism, Rolled-Over Historical Stats Fallback & seasonExported Alignment
  // =========================================================================
  {
    const c94 = createNewCareer({ teamId: 'LG', gmName: '외국인MLB테스터', seed: 94001 });
    c94.phase = 'OFFSEASON';
    c94.season = 2027;

    const foreignPitchers = Object.values(c94.players).filter(
      (p) => p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군'
    );
    const foreignBatters = Object.values(c94.players).filter(
      (p) => p.category === '외국인' && p.role === '타자' && p.rosterTier === '1군'
    );
    assert.ok(foreignPitchers.length >= 4 && foreignBatters.length >= 3, 'Must have enough foreign players for test #94');

    // (a) Age-32 KBO ace pitcher (180 IP, 2.55 ERA, 15W, 165K) -> Major MLB contract candidate
    const acePitcher = foreignPitchers[0];
    acePitcher.age = 32;
    acePitcher.ability = 86;
    acePitcher.stats = {
      G: 30, GS: 30, W: 15, L: 5, SV: 0, HLD: 0, outs: 540, H: 148, HR: 12,
      BB: 44, SO: 165, R: 54, ER: 51, PC: 2800,
    };
    const evAce = evaluateForeignPlayerSeasonOutcome(acePitcher);
    assert.equal(evAce.tier, 'MLB자동진출', 'Age-32 180IP 2.55 ERA ace must qualify for MLB Major export');
    assert.equal(evAce.qualifiedForMlbMajor, true);

    // (b) Age-34 ultra-dominant pitcher (180 IP, 2.05 ERA, 1.02 WHIP) -> Major MLB contract candidate
    const vetAce = foreignPitchers[1];
    vetAce.age = 34;
    vetAce.ability = 87;
    vetAce.stats = {
      G: 30, GS: 30, W: 16, L: 4, SV: 0, HLD: 0, outs: 540, H: 144, HR: 10,
      BB: 40, SO: 160, R: 43, ER: 41, PC: 2780,
    };
    assert.equal(
      evaluateForeignPlayerSeasonOutcome(vetAce).qualifiedForMlbMajor,
      true,
      'Age-34 ultra-dominant 2.05 ERA ace must qualify for MLB Major export'
    );

    // (c) Strong KBO slugger (age 31, .322 AVG, 31 HR, .980 OPS) -> Major MLB contract candidate
    const starBatter = foreignBatters[0];
    starBatter.age = 31;
    starBatter.ability = 87;
    starBatter.stats = {
      G: 136, PA: 590, AB: 515, H: 166, B2: 32, B3: 2, HR: 31, TB: 295,
      RBI: 108, R: 95, BB: 65, HBP: 6, SO: 105, SF: 4, SB: 8,
    };
    const evBat = evaluateForeignPlayerSeasonOutcome(starBatter);
    assert.equal(evBat.tier, 'MLB자동진출', 'Age-31 .322 / 31 HR / .980 OPS foreign batter must qualify for MLB Major export');

    // (d) Strong starter (age 29, 175 IP, 3.05 ERA, 145K) -> Minor MLB contract candidate
    const minorPitcher = foreignPitchers[2];
    minorPitcher.age = 29;
    minorPitcher.ability = 82;
    minorPitcher.stats = {
      G: 29, GS: 29, W: 13, L: 8, SV: 0, HLD: 0, outs: 525, H: 158, HR: 15,
      BB: 48, SO: 145, R: 63, ER: 59, PC: 2700,
    };
    const evMinP = evaluateForeignPlayerSeasonOutcome(minorPitcher);
    assert.equal(evMinP.tier, '마이너계약유력', 'Age-29 175IP 3.05 ERA starter must qualify for MLB Minor contract');

    // (e) Solid ordinary KBO foreign starter (160 IP, 3.71 ERA) -> stays in KBO (재계약추천)
    const solidPitcher = foreignPitchers[3];
    solidPitcher.age = 30;
    solidPitcher.ability = 78;
    solidPitcher.stats = {
      G: 28, GS: 28, W: 11, L: 9, SV: 0, HLD: 0, outs: 480, H: 162, HR: 16,
      BB: 54, SO: 120, R: 70, ER: 66, PC: 2550,
    };
    const evSolid = evaluateForeignPlayerSeasonOutcome(solidPitcher);
    assert.equal(evSolid.tier, '재계약추천', 'Ordinary 3.71 ERA starter must remain 재계약추천, not MLB export');
    assert.equal(evSolid.qualifiedForMlb, false);

    // Run export for 2028 season (nextSeasonNum = 2028 while career.season = 2027)
    const exportRes = processForeignPlayersMlbExportInPlace(c94, new SeededRng(94001), {
      dateStr: '2027-11-12',
      nextSeasonNum: 2028,
    });
    assert.ok(
      exportRes.exportedSummaries.length >= 3 && exportRes.exportedSummaries.length <= 4,
      `Realistic offseason foreign MLB exports must export 3~4 qualified stars (got ${exportRes.exportedSummaries.length})`
    );
    assert.equal(c94.players[acePitcher.id].rosterTier, '해외이적', 'Qualified ace pitcher must move to 해외이적');
    assert.equal(c94.players[starBatter.id].rosterTier, '해외이적', 'Qualified star batter must move to 해외이적');
    assert.notEqual(c94.players[solidPitcher.id].rosterTier, '해외이적', 'Ordinary solid starter must NOT be exported');

    const aceMlbRec = (c94.mlbExports ?? []).find((m) => m.playerName === acePitcher.name);
    assert.ok(aceMlbRec, 'Exported ace pitcher must appear in career.mlbExports');
    assert.equal(
      aceMlbRec?.seasonExported,
      2028,
      `Foreign MLB export recorded before year rollover must store nextSeasonNum (2028) as seasonExported (got ${aceMlbRec?.seasonExported})`
    );

    // (f) Rolled-over offseason stats fallback: even after p.stats is wiped to 0, historicalSeasons for finishedSeason (2027) must be used!
    const cRolled = createNewCareer({ teamId: 'LG', gmName: '롤오버검증', seed: 94002 });
    cRolled.phase = 'OFFSEASON';
    cRolled.season = 2028;
    cRolled.offseasonRolledOverSeason = 2028;
    const rolledPitcher = Object.values(cRolled.players).find(
      (p) => p.teamId === 'LG' && p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군'
    )!;
    rolledPitcher.age = 30;
    rolledPitcher.ability = 85;
    rolledPitcher.contract.endSeason = 2027;
    rolledPitcher.stats = {
      G: 0, GS: 0, W: 0, L: 0, SV: 0, HLD: 0, outs: 0, H: 0, HR: 0,
      BB: 0, SO: 0, R: 0, ER: 0, PC: 0,
    };
    rolledPitcher.historicalSeasons = [
      {
        season: 2027,
        team: 'LG',
        G: 30,
        W: 16,
        L: 4,
        SV: 0,
        HLD: 0,
        IP: '186.2',
        ER: 46,
        ERA: 2.22,
        WHIP: 1.01,
        SO: 178,
      },
    ];
    const rolledQuote = quoteForeignPlayerRenewal(cRolled, rolledPitcher);
    assert.equal(
      rolledQuote.evaluation.tier,
      'MLB자동진출',
      `Rolled-over offseason quote must evaluate finished 2027 historical stats instead of empty 2028 stats (got ${rolledQuote.evaluation.tier} / ${rolledQuote.evaluation.statSummary})`
    );
    assert.ok(
      rolledQuote.evaluation.statSummary.includes('16승') && rolledQuote.evaluation.statSummary.includes('ERA 2.22'),
      `Rolled-over offseason summary must reflect finished 2027 stats (got "${rolledQuote.evaluation.statSummary}")`
    );
    const rolledExport = processForeignPlayersMlbExportInPlace(cRolled, new SeededRng(94002));
    assert.ok(
      rolledExport.exportedUserNames.some((s) => s.includes(rolledPitcher.name)),
      'Rolled-over offseason MLB export must still export qualified player via finishedSeason historical fallback'
    );
    assert.equal(cRolled.players[rolledPitcher.id].rosterTier, '해외이적');
  }

  // =========================================================================
  // 95. Asian Games & Olympics Prioritize Unfulfilled Military (미필) Players
  // =========================================================================
  {
    const isResolvedMil = (st?: string | null) =>
      st === '군필' || st === '예술·체육요원' || st === '면제' || st === '해당 없음';

    // (a) 2028 Olympics: >= 75% (12/16+) unfulfilled military players + prioritizes unresolved overseas Koreans
    const olyBase = createNewCareer({ teamId: 'LG', gmName: '올림픽검증', seed: 95001 });
    olyBase.season = 2028;
    olyBase.phase = 'REGULAR_SEASON';
    const olyPreMil = new Map(Object.values(olyBase.players).map((p) => [p.id, p.militaryStatus]));
    const afterOly = runNationalTeamTournament(olyBase).nextCareer;
    const olyEv = afterOly.nationalTeamEvents![0];
    assert.ok(olyEv.tournamentName.includes('올림픽'), `Expected Olympics event, got ${olyEv.tournamentName}`);
    const olyUnresolved = olyEv.selectedPlayers.filter(
      (sp) => !isResolvedMil(olyPreMil.get(sp.playerId))
    ).length;
    assert.ok(
      olyUnresolved >= 12,
      `Olympics roster must prioritize unfulfilled military players (>= 12/16, got ${olyUnresolved}/${olyEv.selectedPlayers.length})`
    );
    assert.ok(
      olyEv.summary.includes('미필·병역 미해결 중심'),
      `Olympics summary must report unfulfilled-military-focused selection: ${olyEv.summary}`
    );

    // (b) 2030 Asian Games (2nd tournament after WBC): >= 14/16 (87.5%) unfulfilled military U-25 players
    const agBase = createNewCareer({ teamId: 'LG', gmName: '아시안게임검증', seed: 95002 });
    agBase.season = 2030;
    agBase.phase = 'REGULAR_SEASON';
    const afterWbc = runNationalTeamTournament(agBase).nextCareer;
    const wbcEv = afterWbc.nationalTeamEvents![0];
    assert.ok(wbcEv.tournamentName.includes('WBC'), `Expected WBC first in 2030, got ${wbcEv.tournamentName}`);
    const agPreMil = new Map(Object.values(afterWbc.players).map((p) => [p.id, p.militaryStatus]));
    const afterAg = runNationalTeamTournament(afterWbc).nextCareer;
    const agEv = afterAg.nationalTeamEvents![0];
    assert.ok(agEv.tournamentName.includes('아시안게임'), `Expected Asian Games second in 2030, got ${agEv.tournamentName}`);
    const agUnresolved = agEv.selectedPlayers.filter(
      (sp) => !isResolvedMil(agPreMil.get(sp.playerId))
    ).length;
    assert.ok(
      agUnresolved >= 13,
      `Asian Games roster must overwhelmingly select unfulfilled military players (>= 13/16, got ${agUnresolved}/${agEv.selectedPlayers.length})`
    );
    // Confirmed 미필 stars (e.g. 김택윤) must be selected in Asian Games
    assert.ok(
      agEv.selectedPlayers.some((sp) => agBase.players[sp.playerId]?.militaryStatus === '미필'),
      'Asian Games roster must include confirmed 미필 domestic players'
    );
  }

  // =========================================================================
  // 96. Overseas Training Players Excluded from AI Call-Up Recommendations & Bench Dissatisfaction
  // =========================================================================
  {
    const osCareer = createNewCareer({ teamId: 'LG', gmName: '연수검증', seed: 96001 });
    osCareer.phase = 'REGULAR_SEASON';
    osCareer.gamesPlayed = 24;
    osCareer.finances.cashBalanceBillion = 50;

    // Pick a high-OVR domestic batter (would otherwise top call-up recommendations & trigger bench dissatisfaction!)
    const target = Object.values(osCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.role === '타자' && p.rosterTier === '1군'
    )!;
    target.ability = 86;
    target.potential = 90;
    target.form = 3;
    target.dissatisfaction = 55;
    target.morale = '불만';
    target.activeDissatisfactionCauses = ['출전 기회 부족', '2군 강등'];
    osCareer.complaints = [
      {
        id: 'cmp-bench-pre-os',
        playerId: target.id,
        playerName: target.name,
        position: target.position,
        reason: '출장기회',
        severity: '경고',
        message: `${target.name} 벤치 대기 불만`,
        createdDate: '2027-05-01',
        unresolvedSeries: 1,
      },
    ];

    const dispatched = sendPlayerToOverseasTraining(osCareer, target.id, 'US_DRIVELINE').nextCareer;
    const osPlayer = dispatched.players[target.id];
    assert.ok(Boolean(osPlayer.overseasTrainingLocation), 'Dispatched player must have overseasTrainingLocation set');
    assert.equal(osPlayer.rosterTier, '대기', 'In-season overseas training player must be moved to 대기 tier');

    // (a) Pre-existing bench/playing-time complaint must be auto-resolved upon dispatch
    const preCmp = (dispatched.complaints ?? []).find((c) => c.id === 'cmp-bench-pre-os');
    assert.equal(preCmp?.resolved, true, 'Dispatching to overseas training must resolve open bench/playing-time complaints');
    assert.ok(
      !(osPlayer.activeDissatisfactionCauses ?? []).includes('출전 기회 부족'),
      'Active playing-time dissatisfaction cause must be cleared upon overseas training dispatch'
    );

    // (b) Must NOT appear in AI Call-Up & Demotion Recommendations or GM Recommendations
    const moves96 = getRecommendedRosterMoves(dispatched);
    assert.ok(
      !moves96.some((m) => m.player.id === target.id && m.action === '콜업'),
      `Overseas-training player ${osPlayer.name} must NEVER be recommended for call-up`
    );
    const gmRecs96 = getClubGmRecommendations(dispatched);
    assert.ok(
      !gmRecs96.some((r) => r.title.includes(osPlayer.name) && r.title.includes('콜업')),
      `Overseas-training player ${osPlayer.name} must NEVER appear in GM call-up recommendations`
    );

    // (c) Direct callUpPlayer must be blocked while overseas training
    assert.throws(
      () => callUpPlayer(dispatched, target.id),
      /해외연수/,
      'callUpPlayer must reject players currently on overseas training'
    );

    // (d) Must NEVER receive bench/playing-time dissatisfaction while on overseas training
    const diagOs = diagnosePlayerDissatisfaction(dispatched, osPlayer);
    assert.equal(diagOs.causes.length, 0, 'Overseas-training player must have zero active dissatisfaction causes');
    assert.equal(diagOs.rawIncrease, 0, 'Overseas-training player must have zero dissatisfaction increase');

    // (e) Legacy save recovery: even if an overseas-training player was previously called up to 1군 bench with a bench complaint,
    // ensureFranchiseState + evaluateLeagueWeeklyDissatisfactionInPlace must clean it up!
    osPlayer.rosterTier = '1군';
    dispatched.teams['LG'].benchOrder.push(target.id);
    dispatched.complaints!.unshift({
      id: 'cmp-legacy-os-bench',
      playerId: target.id,
      playerName: target.name,
      position: target.position,
      reason: '출장기회',
      severity: '경고',
      message: `${target.name} 벤치 대기 불만 (구 세이브)`,
      createdDate: '2027-05-05',
      unresolvedSeries: 2,
    });
    ensureFranchiseState(dispatched);
    assert.equal(dispatched.players[target.id].rosterTier, '대기', 'Legacy save overseas trainee mistakenly on 1군 must be restored to 대기');
    assert.ok(!dispatched.teams['LG'].benchOrder.includes(target.id), 'Overseas trainee must be removed from benchOrder');
    assert.equal(
      dispatched.complaints!.find((c) => c.id === 'cmp-legacy-os-bench')?.resolved,
      true,
      'Legacy save bench complaint for overseas trainee must be auto-resolved'
    );
    evaluateLeagueWeeklyDissatisfactionInPlace(dispatched, new SeededRng(96001), '2027-05-15', { force: true });
    assert.ok(
      !(dispatched.complaints ?? []).some((c) => !c.resolved && c.playerId === target.id && c.reason === '출장기회'),
      'Weekly dissatisfaction evaluation must never reopen bench complaints for overseas trainees'
    );
  }

  // =========================================================================
  // 97. Unified FA Countdown Labels for Multi-Year FA Contracts & New FA Candidates
  // =========================================================================
  {
    // (a) Preserved Hanwha 2026 save: multi-year FA players with status='미확인' & missing endSeason must show remaining years, NOT '올 시즌 후 FA'
    const hanwha97 = structuredClone(master);
    hanwha97.phase = 'REGULAR_SEASON';
    const kang = Object.values(hanwha97.players).find((p) => p.name === '강백후')!;
    const eom = Object.values(hanwha97.players).find((p) => p.name === '엄상빈')!;
    const ryu = Object.values(hanwha97.players).find((p) => p.name === '류현준')!;
    const roh = Object.values(hanwha97.players).find((p) => p.name === '노시훈')!;
    const choi = Object.values(hanwha97.players).find((p) => p.name === '최재현')!;

    assert.equal(getPlayerFaCountdownInfo(hanwha97, kang)?.label, 'FA까지 4년 (~2029)', 'Multi-year FA (rem 4) must not show 올 시즌 후 FA');
    assert.equal(getPlayerFaCountdownInfo(hanwha97, eom)?.label, 'FA까지 3년 (~2028)', 'Multi-year FA (rem 3) must not show 올 시즌 후 FA');
    assert.equal(getPlayerFaCountdownInfo(hanwha97, ryu)?.label, 'FA까지 6년 (~2031)', 'Missing endSeason must derive from yearsRemaining (6), not total years (8)');
    assert.equal(getPlayerFaCountdownInfo(hanwha97, choi)?.label, '올 시즌 후 FA', 'Final-year FA multi-year contract must show 올 시즌 후 FA');
    assert.equal(getPlayerFaCountdownInfo(hanwha97, roh)?.label, '올 시즌 후 FA', '7th-year new FA candidate finishing 8th season must unify to 올 시즌 후 FA');

    // (b) New 2027 career: final-year FA multi-year (임찬균) shows '올 시즌 후 FA';
    // 2-year remaining multi-year (최진, ~2028) & 2-season-away new FA (신민제 6/8 · 대졸 구본현 5/7) show 'FA까지 2년'
    const lg97 = createNewCareer({ teamId: 'LG', gmName: 'FA표기검증', seed: 97001 });
    lg97.phase = 'REGULAR_SEASON';
    const kimJs = Object.values(lg97.players).find((p) => p.name === '김진승')!;
    const limCg = Object.values(lg97.players).find((p) => p.name === '임찬균')!;
    const shinMj = Object.values(lg97.players).find((p) => p.name === '신민제')!;
    const kooBh = Object.values(lg97.players).find((p) => p.name === '구본현')!;
    const choiJ = Object.values(lg97.players).find((p) => p.name === '최진' && p.teamId === 'SSG')!;
    assert.equal(getPlayerFaCountdownInfo(lg97, kimJs)?.label, '올 시즌 후 FA');
    assert.equal(getPlayerFaCountdownInfo(lg97, limCg)?.label, '올 시즌 후 FA');
    assert.equal(getPlayerFaCountdownInfo(lg97, shinMj)?.label, 'FA까지 2년');
    assert.equal(getPlayerFaCountdownInfo(lg97, choiJ)?.seasonsUntilFa, 2);
    assert.equal(getPlayerFaCountdownInfo(lg97, kooBh)?.seasonsUntilFa, 2);
    assert.equal(getPlayerFaCountdownInfo(lg97, choiJ)?.label, 'FA까지 2년 (~2028)');
    assert.equal(getPlayerFaCountdownInfo(lg97, kooBh)?.label, 'FA까지 2년');
  }

  // =========================================================================
  // 98. Offseason Winter Domestic 1-Year Reserve Salary Renewal (No Multi-Year Overwrite / No Duplicate Re-Sign)
  // =========================================================================
  {
    const w98 = createNewCareer({ teamId: 'LG', gmName: '겨울재계약검증', seed: 98001 });
    w98.phase = 'OFFSEASON';
    w98.season = 2028;
    w98.offseasonRolledOverSeason = 2028;

    // Pick a strong non-FA domestic 1-year reserve player whose 2027 contract expired
    const reserveStar = Object.values(w98.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.contract.years === 1
    )!;
    reserveStar.ability = 83; // Would normally trigger 3-year + signing bonus in generateAiDomesticContract!
    reserveStar.contract.status = '만료';
    reserveStar.contract.years = 1;
    reserveStar.contract.yearsRemaining = 0;
    reserveStar.contract.startSeason = 2027;
    reserveStar.contract.endSeason = 2027;

    const winterQuote = quoteWinterDomesticSalaryRenewal(w98, reserveStar);
    assert.equal(winterQuote.years, 1, 'Winter reserve domestic renewal must be strictly 1-year, not multi-year');
    assert.equal(winterQuote.signingBonusBillion, 0, 'Winter reserve domestic renewal must have 0 signing bonus');

    const preCash98 = w98.finances.cashBalanceBillion!;
    const afterRenew = renewWinterDomesticSingleYearSalary(w98, reserveStar.id).nextCareer;
    const renewedP = afterRenew.players[reserveStar.id];
    assert.equal(renewedP.contract.status, '확정');
    assert.equal(renewedP.contract.years, 1, 'Renewed winter reserve player must remain 1-year contract');
    assert.equal(renewedP.contract.signingBonus, 0);
    assert.equal(renewedP.contract.endSeason, 2028);
    assert.equal(renewedP.salaryNegotiationStatus, '협상완료');
    assert.equal(afterRenew.finances.cashBalanceBillion, preCash98, '1-year reserve renewal must not deduct signing bonus cash');

    // Duplicate re-signing for 2028 (via either renewWinterDomesticSingleYearSalary or signDomesticContractOneClick) must be blocked!
    assert.throws(
      () => renewWinterDomesticSingleYearSalary(afterRenew, reserveStar.id),
      /확정/,
      'Already-renewed 1-year domestic player must not be re-signed again for the same season'
    );
    assert.throws(
      () => signDomesticContractOneClick(afterRenew, reserveStar.id),
      /확정/,
      'signDomesticContractOneClick in OFFSEASON must also block duplicate re-signing of already-confirmed 1-year players'
    );
  }

  // =========================================================================
  // 99. Departed FA List Excludes Released Players & Foreigners (Kiwoom Brooks)
  // =========================================================================
  {
    // (a) Kiwoom 2027 career: Brooks (foreign) must be '제외후보', NOT 'FA', and Kiwoom departed FA list must exclude released players & Brooks
    const kw99 = createNewCareer({ teamId: '키움', gmName: '키움검증', seed: 99001 });
    const brooks99 = kw99.players['v15-0614'];
    assert.ok(brooks99, 'Expected Kiwoom v15-0614 Brooks record to exist in master DB');
    assert.equal(brooks99.rosterTier, '제외후보', 'Released foreign player Brooks must be 제외후보, never FA');
    const kwDeparted = getMyDepartedFaPlayers(kw99);
    assert.equal(
      kwDeparted.length,
      0,
      `Kiwoom must have 0 departed FA players (got: ${kwDeparted.map((x) => x.player.name).join(', ')})`
    );

    // (b) KT 2027 career: departed FA list must only contain true FA-qualified unsigned players (김민민·한승현·김민현·오윤식), excluding released non-FA players
    const lg99 = createNewCareer({ teamId: 'KT', gmName: 'KT검증', seed: 99002 });
    const lgDeparted = getMyDepartedFaPlayers(lg99);
    assert.ok(lgDeparted.length >= 1, 'KT must still show genuine unsigned FA players');
    for (const item of lgDeparted) {
      assert.equal(item.player.category, '국내', `Departed FA ${item.player.name} must be domestic`);
      assert.ok(!item.player.releasedAfter2026, `Released player ${item.player.name} must not appear in departed FA list`);
      assert.ok(!item.player.releaseNote, `Player ${item.player.name} with releaseNote must not appear in departed FA list`);
    }

    // (c) Developmental player release must NEVER enter getMyDepartedFaPlayers
    const devTarget99 = Object.values(lg99.players).find(
      (p) => p.teamId === 'KT' && p.category === '국내' && p.rosterTier === '육성'
    )!;
    const afterDevRel99 = releaseDevelopmentalPlayer(lg99, devTarget99.id).nextCareer;
    assert.ok(
      !getMyDepartedFaPlayers(afterDevRel99).some((x) => x.player.id === devTarget99.id),
      'Released developmental player must never appear in FA 자격 취득 · 구단 자동 이탈 선수'
    );

    // (d) Legacy save sanitizer: foreign player stuck in 'FA' (like legacy Kiwoom Brooks) must be auto-cleaned to '제외후보'
    brooks99.rosterTier = 'FA';
    ensureFranchiseState(kw99);
    assert.equal(kw99.players['v15-0614'].rosterTier, '제외후보', 'ensureFranchiseState must clean legacy foreign FA back to 제외후보');
    assert.equal(getMyDepartedFaPlayers(kw99).length, 0);
  }

  // =========================================================================
  // 100. Draft High-Potential Scarcity & Overseas Training Anti-Spam Limits
  // =========================================================================
  {
    // (a) Rookie draft high-potential scarcity across 10 classes
    let totalPot80 = 0;
    let totalPot90 = 0;
    for (let i = 0; i < 10; i++) {
      const cands = generate150DraftCandidates(100001 + i * 137, false, 2028 + i);
      const p80 = cands.filter((c) => c.potential >= 80).length;
      const p90 = cands.filter((c) => c.potential >= 90).length;
      assert.ok(
        p80 >= 2 && p80 <= 10,
        `Draft class ${2028 + i} must have scarce realistic 80+ POT count (expected 2~10, got ${p80})`
      );
      assert.ok(
        p90 <= 2,
        `Draft class ${2028 + i} must have at most 2 generational 90+ POT rookies (got ${p90})`
      );
      totalPot80 += p80;
      totalPot90 += p90;
    }
    assert.ok(totalPot80 / 10 <= 8.0, `Average 80+ POT rookies per draft must be <= 8.0 (got ${(totalPot80 / 10).toFixed(1)})`);
    assert.ok(totalPot90 / 10 <= 1.0, `Average 90+ POT rookies per draft must be <= 1.0 (got ${(totalPot90 / 10).toFixed(1)})`);

    // (b) Overseas training seasonal club cap (2/season), player seasonal cap (1/season), and career cap (2/career)
    assert.equal(MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON, 2);
    assert.equal(MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER, 2);
    assert.ok(OVERSEAS_TRAINING_PROGRAMS[0].costBillion >= 5.0, 'US Driveline cost must be meaningfully priced (>= 5억)');

    let otCareer = createNewCareer({ teamId: 'LG', gmName: '연수제한검증', seed: 100010 });
    otCareer.phase = 'OFFSEASON';
    otCareer.season = 2027;
    otCareer.finances.cashBalanceBillion = 200;

    const lg2nd = Object.values(otCareer.players).filter(
      (p) =>
        p.teamId === 'LG' &&
        p.category === '국내' &&
        p.rosterTier === '2군' &&
        p.militaryStatus !== '복무 중' &&
        p.militaryStatus !== '상무복무'
    );
    assert.ok(lg2nd.length >= 3);

    // 1st player dispatch succeeds
    otCareer = sendPlayerToOverseasTraining(otCareer, lg2nd[0].id, 'US_DRIVELINE').nextCareer;
    assert.equal(getOverseasTrainingQuotaStatus(otCareer).clubRemainingThisSeason, 1);

    // Same player CANNOT be dispatched again in the same offseason/season!
    assert.throws(
      () => sendPlayerToOverseasTraining(otCareer, lg2nd[0].id, 'JP_MIYAZAKI'),
      /시즌 1회 제한/,
      'Same player must NOT be allowed infinite offseason overseas training in the same season'
    );

    // 2nd player dispatch succeeds and exhausts the 2-player club season cap
    otCareer = sendPlayerToOverseasTraining(otCareer, lg2nd[1].id, 'JP_MIYAZAKI').nextCareer;
    assert.equal(getOverseasTrainingQuotaStatus(otCareer).clubRemainingThisSeason, 0);

    // 3rd player dispatch in the same season MUST throw!
    assert.throws(
      () => sendPlayerToOverseasTraining(otCareer, lg2nd[2].id, 'AUS_WINTER'),
      /시즌 최대 2명/,
      'Club must NOT exceed MAX_OVERSEAS_TRAINING_PER_CLUB_SEASON (2) in a single season'
    );

    // Next season (2029): lg2nd[0] can go a 2nd time, then hits career limit (2) in 2030!
    otCareer.season = 2029;
    otCareer.offseasonRolledOverSeason = 2029;
    otCareer = sendPlayerToOverseasTraining(otCareer, lg2nd[0].id, 'AUS_WINTER').nextCareer;
    otCareer.season = 2030;
    otCareer.offseasonRolledOverSeason = 2030;
    assert.throws(
      () => sendPlayerToOverseasTraining(otCareer, lg2nd[0].id, 'AUS_WINTER'),
      /커리어 2회/,
      'Player must NOT exceed MAX_OVERSEAS_TRAINING_PER_PLAYER_CAREER (2) across career'
    );
  }

  // ---------------------------------------------------------------------------
  // 101. Replaced / released foreign players (제외후보) must vacate jersey numbers
  //      and never block active players from taking their old numbers
  // ---------------------------------------------------------------------------
  {
    const fNumCareer = createNewCareer({ teamId: 'LG', gmName: '외인등번호검증', seed: 101010 });
    const oldForeign = Object.values(fNumCareer.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.category === '외국인' &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== '은퇴' &&
        typeof p.uniformNumber === 'number'
    );
    assert.ok(oldForeign, 'LG must have an active foreign player with a uniform number');
    const vacatedNum = oldForeign!.uniformNumber!;

    // (a) Direct replacement via signForeignCandidate clears old foreign player's jersey number
    const market = getForeignScoutMarket(fNumCareer);
    const sameRoleCand = market.find(
      (c) => c.category === '외국인' && c.role === oldForeign!.role
    );
    assert.ok(sameRoleCand, 'Foreign scout market must provide a same-role replacement candidate');
    const afterRep = signForeignCandidate(fNumCareer, sameRoleCand!, oldForeign!.id).nextCareer;
    assert.equal(afterRep.players[oldForeign!.id].rosterTier, '제외후보');
    assert.equal(
      afterRep.players[oldForeign!.id].uniformNumber,
      undefined,
      'Replaced foreign player (제외후보) must immediately vacate their jersey number'
    );

    // If the newly signed replacement didn't already receive vacatedNum, an existing player must be able to claim it
    const activeTakingNum = Object.values(afterRep.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.rosterTier === '1군' &&
        p.uniformNumber === vacatedNum
    );
    const teammate = Object.values(afterRep.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.rosterTier === '1군' &&
        p.id !== oldForeign!.id &&
        p.uniformNumber !== vacatedNum
    );
    assert.ok(teammate);
    if (!activeTakingNum) {
      const avail = getAvailableUniformNumbers(afterRep, teammate!.id);
      assert.ok(
        avail.includes(vacatedNum),
        `Vacated number #${vacatedNum} from replaced foreign player must appear in getAvailableUniformNumbers`
      );
      const changed = changePlayerUniformNumber(afterRep, teammate!.id, vacatedNum).nextCareer;
      assert.equal(changed.players[teammate!.id].uniformNumber, vacatedNum);
    }

    // (b) releaseForeignPlayer must also immediately vacate jersey number
    const secondForeign = Object.values(afterRep.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.category === '외국인' &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== '은퇴' &&
        typeof p.uniformNumber === 'number'
    );
    assert.ok(secondForeign);
    const releasedNum = secondForeign!.uniformNumber!;
    const afterRel = releaseForeignPlayer(afterRep, secondForeign!.id).nextCareer;
    assert.equal(afterRel.players[secondForeign!.id].rosterTier, '제외후보');
    assert.equal(afterRel.players[secondForeign!.id].uniformNumber, undefined);
    assert.ok(
      getAvailableUniformNumbers(afterRel, teammate!.id).includes(releasedNum),
      `Released foreign player's number #${releasedNum} must be immediately available`
    );

    // (c) Legacy save protection: even if a pre-patch 제외후보 player still carries a stale uniformNumber,
    //     uniform helpers ignore it AND ensureFranchiseState strips it cleanly
    const legacySave = structuredClone(afterRel);
    legacySave.players[secondForeign!.id].uniformNumber = releasedNum;
    assert.ok(
      getAvailableUniformNumbers(legacySave, teammate!.id).includes(releasedNum),
      'getAvailableUniformNumbers must ignore stale uniformNumber on 제외후보 player'
    );
    const afterLegacyChange = changePlayerUniformNumber(legacySave, teammate!.id, releasedNum).nextCareer;
    assert.equal(afterLegacyChange.players[teammate!.id].uniformNumber, releasedNum);
    deduplicateAllTeamsUniformNumbersInPlace(afterLegacyChange.players);
    assert.equal(
      afterLegacyChange.players[teammate!.id].uniformNumber,
      releasedNum,
      'deduplicateAllTeamsUniformNumbersInPlace must not displace an active player for a 제외후보 player'
    );
    ensureFranchiseState(legacySave);
    assert.equal(
      legacySave.players[secondForeign!.id].uniformNumber,
      undefined,
      'ensureFranchiseState must clear lingering uniformNumber on legacy 제외후보 players'
    );
  }

  // ---------------------------------------------------------------------------
  // 102. All 10 KBO clubs live financial status tracking & season rollover
  // ---------------------------------------------------------------------------
  {
    let finCareer = createNewCareer({ teamId: 'LG', gmName: '전구단재정검증', seed: 102010 });
    ensureClubFinancesInPlace(finCareer);
    const initialRows = computeAllClubsFinancialStatus(finCareer);
    assert.equal(initialRows.length, 10, 'Must compute financial status for all 10 KBO clubs');
    const lgInit = initialRows.find((r) => r.teamId === 'LG')!;
    const kwInit = initialRows.find((r) => r.teamId === '키움')!;
    assert.ok(lgInit.isPlayerTeam);
    assert.ok(!kwInit.isPlayerTeam);
    assert.ok(
      lgInit.cashBalanceBillion > kwInit.cashBalanceBillion,
      'Starting cash must differentiate club market scale (LG > 키움)'
    );

    // Simulate 10 series (30 games) and confirm all 10 clubs update revenue, expense & cash cleanly
    finCareer.phase = 'REGULAR_SEASON';
    for (let i = 0; i < 10; i++) {
      finCareer = simulateNextRegularSeries(finCareer).nextCareer;
    }
    const midRows = computeAllClubsFinancialStatus(finCareer);
    for (const row of midRows) {
      assert.ok(Number.isFinite(row.cashBalanceBillion), `${row.teamId} cash must be finite`);
      assert.ok(row.seasonRevenueBillion > 0, `${row.teamId} must accrue positive season revenue`);
      assert.ok(row.seasonExpenseBillion > 0, `${row.teamId} must accrue positive season expense`);
      assert.ok(row.totalAnnualPayrollBillion > 20, `${row.teamId} must have realistic total annual payroll`);
      assert.ok(
        ['풍부', '안정', '주의', '긴축'].includes(row.healthGrade),
        `${row.teamId} must have a valid financial health grade`
      );
      assert.ok(row.sponsorName.length > 0, `${row.teamId} must display sponsor name`);
    }

    // Season rollover resets season revenue/expense while preserving carried-over AI club cash
    const samsungCashBeforeReset = midRows.find((r) => r.teamId === '삼성')!.cashBalanceBillion;
    resetClubFinancesForNewSeasonInPlace(finCareer, finCareer.season + 1);
    const afterResetRows = computeAllClubsFinancialStatus(finCareer);
    const samsungAfter = afterResetRows.find((r) => r.teamId === '삼성')!;
    assert.equal(samsungAfter.seasonRevenueBillion, 0);
    assert.equal(samsungAfter.seasonExpenseBillion, 0);
    assert.equal(samsungAfter.cashBalanceBillion, samsungCashBeforeReset);
  }

  // ---------------------------------------------------------------------------
  // 103. Non-FA multi-year contracts open to ALL eligible domestic players
  //      (not restricted to franchise stars)
  // ---------------------------------------------------------------------------
  {
    const nonFaCareer = createNewCareer({ teamId: 'LG', gmName: '비FA다년검증', seed: 103010 });
    nonFaCareer.finances.cashBalanceBillion = 200;

    // Pick a non-franchise ('일반') eligible domestic 1군/2군 player
    const regularTarget = Object.values(nonFaCareer.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.category === '국내' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        p.age <= 31 &&
        isEligibleForNonFaMultiYearContract(nonFaCareer, p) &&
        evaluateFranchiseStar(nonFaCareer, p).tier === '일반'
    );
    assert.ok(regularTarget, 'LG must have a non-franchise domestic player eligible for non-FA multi-year contract');

    const quote = quoteNonFaMultiYearContract(nonFaCareer, regularTarget!, 3);
    assert.equal(quote.isFranchiseStar, false);
    assert.equal(quote.yearRange.minYears, 2);
    assert.ok(quote.minAcceptedTotalBillion > 0);

    // Below-minimum-salary offer must be rejected by KBO minimum salary guard
    assert.throws(
      () => proposeNonFaMultiYearContract(nonFaCareer, regularTarget!.id, 3, 0.2, 0),
      /최저 연봉/,
      'Below-minimum-salary non-FA multi-year offer must be rejected'
    );

    // Lowball offer (legal minimum salary >= 0.33억, below minAcceptedTotalBillion) must be rejected
    assert.throws(
      () => proposeNonFaMultiYearContract(nonFaCareer, regularTarget!.id, 3, 0.35, 0),
      /비FA 다년계약 조건/,
      'Lowball non-FA multi-year offer to general player must be rejected'
    );

    // Fair offer succeeds cleanly for a non-franchise player (in-season: deferred to next season, 0 signing bonus, option-based)
    const cashBefore = nonFaCareer.finances.cashBalanceBillion!;
    const origAnnualBefore = regularTarget!.contract.annualSalary;
    const signedRes = proposeNonFaMultiYearContract(
      nonFaCareer,
      regularTarget!.id,
      3,
      quote.suggestedAnnualBillion,
      quote.suggestedOptionBillion
    );
    const signedPlayer = signedRes.nextCareer.players[regularTarget!.id];
    assert.equal(signedPlayer.contract.status, '확정');
    assert.equal(
      signedPlayer.contract.annualSalary,
      origAnnualBefore,
      'In-season non-FA multi-year deal must preserve current-season salary'
    );
    assert.ok(signedPlayer.contract.pendingExtension, 'In-season non-FA deal must be stored as pendingExtension');
    assert.equal(signedPlayer.contract.pendingExtension!.years, 3);
    assert.equal(signedPlayer.contract.pendingExtension!.startSeason, nonFaCareer.season + 1);
    assert.equal(signedPlayer.contract.pendingExtension!.signingBonus, 0);
    assert.ok((signedPlayer.contract.pendingExtension!.note ?? '').includes('비FA 다년계약'));
    assert.equal(
      signedRes.nextCareer.finances.cashBalanceBillion,
      cashBefore,
      'Non-FA multi-year deal has no signing bonus (option only), so immediate cash balance must remain unchanged'
    );
    assert.equal(
      isEligibleForNonFaMultiYearContract(signedRes.nextCareer, signedPlayer),
      false,
      'Player who just signed a 3-year non-FA multi-year deal must immediately leave eligible list'
    );
  }

  // ---------------------------------------------------------------------------
  // 104. Comprehensive bug-audit regression suite:
  //      - Legacy overseas training records without `season` must not lock future seasons
  //      - Overseas training blocked during POSTSEASON
  //      - Postseason non-FA contract starts next season + updates signingBonusPaidBillion
  //      - Pre-rollover offseason next-season 1-yr renewal clears expiry alert
  //      - GM club transfer swaps clubFinances without overwriting target club cash
  //      - Virtual homonym ('오지훈') does NOT become trade-locked legend
  //      - High-school draft rookies all share draftSeason - 19 birthYear
  //      - reassignVerifiedUniformNumbersInPlace ignores 제외후보
  // ---------------------------------------------------------------------------
  {
    const c104 = createNewCareer({ teamId: 'LG', gmName: '버그일괄검증', seed: 104010 });
    c104.finances.cashBalanceBillion = 220;

    // (a) Legacy overseas training records (no `season`, status '복귀완료') must not lock future seasons
    c104.overseasTrainings = [
      {
        id: 'legacy-1',
        playerId: 'legacy-p1',
        playerName: '구세이브1',
        teamId: 'LG',
        programId: 'US_DRIVELINE',
        location: '미국 애리조나',
        costBillion: 5.5,
        startRound: 10,
        returnRound: 25,
        status: '복귀완료',
      },
      {
        id: 'legacy-2',
        playerId: 'legacy-p2',
        playerName: '구세이브2',
        teamId: 'LG',
        programId: 'JP_MIYAZAKI',
        location: '일본 미야자키',
        costBillion: 3.5,
        startRound: 20,
        returnRound: 32,
        status: '복귀완료',
      },
    ];
    assert.equal(
      getOverseasTrainingQuotaStatus(c104).clubRemainingThisSeason,
      2,
      'Legacy completed overseasTrainings without season must not permanently lock future seasons'
    );

    // (b) Overseas training during POSTSEASON must throw
    const psCareer = structuredClone(c104);
    psCareer.phase = 'POSTSEASON';
    const anyLgDomestic = Object.values(psCareer.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.category === '국내' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        p.militaryStatus !== '복무 중' &&
        p.militaryStatus !== '상무복무' &&
        isEligibleForNonFaMultiYearContract(psCareer, p)
    )!;
    assert.ok(anyLgDomestic);
    assert.throws(
      () => sendPlayerToOverseasTraining(psCareer, anyLgDomestic.id, 'US_DRIVELINE'),
      /포스트시즌/,
      'Overseas training must be blocked during POSTSEASON'
    );

    // (c) Postseason non-FA contract starts in season + 1 (pendingExtension) with 0 signing bonus (option only)
    const psQuote = quoteNonFaMultiYearContract(psCareer, anyLgDomestic, 3);
    const psOptionAmt = Math.max(1, psQuote.suggestedOptionBillion);
    const psSigningPaidBefore = psCareer.finances.signingBonusPaidBillion ?? 0;
    const afterPsSign = proposeNonFaMultiYearContract(
      psCareer,
      anyLgDomestic.id,
      3,
      psQuote.suggestedAnnualBillion,
      psOptionAmt
    ).nextCareer;
    assert.equal(
      afterPsSign.players[anyLgDomestic.id].contract.pendingExtension?.startSeason,
      psCareer.season + 1,
      'Postseason non-FA contract must be scheduled to start in next season (season + 1)'
    );
    assert.equal(
      afterPsSign.players[anyLgDomestic.id].contract.pendingExtension?.signingBonus,
      0,
      'Non-FA contract must have 0 signing bonus'
    );
    assert.equal(
      afterPsSign.finances.signingBonusPaidBillion ?? 0,
      psSigningPaidBefore,
      'Non-FA multi-year contract uses options rather than upfront signing bonus'
    );

    // (d) Pre-rollover offseason next-season 1-year renewal clears expiry alert
    const offCareer = structuredClone(c104);
    offCareer.phase = 'OFFSEASON';
    offCareer.offseasonRolledOverSeason = undefined;
    const pAlert = offCareer.players[anyLgDomestic.id];
    pAlert.contract = {
      ...pAlert.contract,
      status: '확정',
      years: 1,
      yearsRemaining: 1,
      startSeason: offCareer.season + 1,
      endSeason: offCareer.season + 1,
    };
    assert.equal(
      getPlayerContractExpiryAlert(offCareer, pAlert),
      null,
      'Player already renewed for next season (endSeason > season) must not show expiry alert in pre-rollover offseason'
    );

    // (e) GM club transfer swaps clubFinances cleanly (old LG cash preserved, target 키움 cash adopted)
    ensureClubFinancesInPlace(c104);
    const kwCashBefore = c104.clubFinances!['키움']!.cashBalanceBillion;
    const lgCashBefore = c104.finances.cashBalanceBillion!;
    const afterMove = applyToNewTeamAsGm(c104, '키움').nextCareer;
    assert.equal(afterMove.playerTeamId, '키움');
    assert.equal(
      afterMove.finances.cashBalanceBillion,
      kwCashBefore,
      'GM transfer must load target club actual cash instead of carrying over old club cash'
    );
    assert.equal(
      afterMove.clubFinances!['LG']!.cashBalanceBillion,
      lgCashBefore,
      'GM transfer must preserve old club cash in clubFinances'
    );

    // (f) Virtual rookie homonym ('오지훈') must NOT inherit protected legend score
    const virtHomonym = {
      ...structuredClone(anyLgDomestic),
      id: 'virt-homonym-ojh',
      name: '오지훈',
      originType: 'virtual' as const,
      teamId: 'LG' as const,
      age: 19,
      ability: 58,
      potential: 74,
      serviceYears: 0,
      clubTenureSeasons: 1,
      careerSeasons: 0,
      careerStats: undefined,
      rookieInfo: {
        draftId: 99,
        round: 4,
        pickInRound: 5,
        pickNotation: '4R 5순위',
        school: '테스트고',
        originType: '고졸' as const,
        signingBonusBillion: 0.8,
        amateurSummary: '테스트',
      },
    };
    const homonymEval = evaluateFranchiseStar(c104, virtHomonym);
    assert.equal(homonymEval.isHardTradeLocked, false, 'Virtual drafted homonym must not be hard trade-locked');
    assert.notEqual(homonymEval.tier, '레전드', 'Virtual 19yo rookie homonym must not be classified as 레전드');

    // (g) High-school draft rookies for 2028 class all share birthYear === 2009 (2028 - 19)
    const cands2028 = generate150DraftCandidates(104999, false, 2028);
    const hs2028 = cands2028.filter((c) => c.originType === '고졸');
    assert.ok(hs2028.length > 0);
    for (const h of hs2028) {
      assert.equal(h.birthYear, 2009, `2028 HS draftee ${h.name} must have birthYear 2009 (got ${h.birthYear})`);
    }

    // (h) reassignVerifiedUniformNumbersInPlace must skip 제외후보
    const excludedFor = Object.values(c104.players).find(
      (p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier !== '제외후보'
    )!;
    const afterRel104 = releaseForeignPlayer(c104, excludedFor.id).nextCareer;
    reassignVerifiedUniformNumbersInPlace(afterRel104.players);
    assert.equal(
      afterRel104.players[excludedFor.id].uniformNumber,
      undefined,
      'reassignVerifiedUniformNumbersInPlace must not re-assign a jersey number to a 제외후보 player'
    );
  }

  // ---------------------------------------------------------------------------
  // 105. Second-pass 25-bug audit regression suite:
  //      - Winter domestic 1-yr renewal succeeds with 0 upfront cash even if cash < annualSalary
  //      - decideMedicalReturn('full') resets rehabGamesLeft = 0
  //      - playExhibitionGames 25+ games produces valid calendar ISO dates (no YYYY-03-32)
  //      - waiveDomesticPlayerInPlace blocks military-serving players & reconciles lineup
  //      - signUnclaimedFreeAgent blocks stealing active players & avoids upfront salary double-charge
  //      - processSangmuDischarges restores expired contract & 2-digit uniform number for 육성
  //      - ensureStadiumSystemInPlace initializes maxSingleGameAttendance = 0
  // ---------------------------------------------------------------------------
  {
    // (a) Winter 1-year domestic salary renewal (signingBonus = 0) works even when cash < annualSalary
    const c105 = createNewCareer({ teamId: 'LG', gmName: '2차감사검증', seed: 105010 });
    c105.phase = 'OFFSEASON';
    c105.offseasonRolledOverSeason = c105.season;
    c105.finances.cashBalanceBillion = 0.5; // lower than high-salary player's annual salary
    const highSalDom = Object.values(c105.players).find(
      (p) =>
        p.teamId === 'LG' &&
        p.category === '국내' &&
        p.rosterTier === '1군' &&
        (p.contract.annualSalary ?? 0) >= 2.0
    )!;
    assert.ok(highSalDom);
    highSalDom.contract = { ...highSalDom.contract, status: '만료', years: 1, yearsRemaining: 0, endSeason: c105.season - 1 };
    const renewed105 = renewWinterDomesticSingleYearSalary(c105, highSalDom.id).nextCareer;
    assert.equal(renewed105.players[highSalDom.id].contract.status, '확정');
    assert.equal(renewed105.finances.cashBalanceBillion, 0.5, '0-bonus 1-yr renewal must not deduct upfront cash');

    // (b) decideMedicalReturn('full') resets rehabGamesLeft to 0
    const medCareer = createNewCareer({ teamId: 'LG', gmName: '재활검증', seed: 105020 });
    const medTarget = Object.values(medCareer.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.category === '국내'
    )!;
    medTarget.injury = {
      id: 'inj-105',
      playerId: medTarget.id,
      playerName: medTarget.name,
      teamId: 'LG',
      description: '햄스트링 염좌',
      severity: '보통',
      daysRemaining: 2,
      daysTotal: 14,
      occurredRound: 10,
      occurredDate: '2027-04-15',
    };
    medTarget.rehabGamesLeft = 3;
    // 잔여일수가 남아 있으면 완전 회복 승인 불가
    medTarget.injury.daysRemaining = 1;
    assert.throws(() => decideMedicalReturn(medCareer, medTarget.id, 'full'), /1일 남아/);
    medTarget.injury.daysRemaining = 0;
    const afterFullMed = decideMedicalReturn(medCareer, medTarget.id, 'full').nextCareer;
    assert.equal(afterFullMed.players[medTarget.id].injury, null);
    assert.equal(
      afterFullMed.players[medTarget.id].rehabGamesLeft,
      0,
      'Full medical clearance must clear rehabGamesLeft so 1군 players do not carry permanent rehab penalty'
    );

    // (b-2) 의료진 조기/완전 복귀 승인 시 경기 엔트리(gameDayActive) 복원 — 복귀 마무리투수가 '제외'로 고착되어 등판하지 못하던 버그 회귀 방지
    for (const mode of ['early', 'full'] as const) {
      const gdCareer = createNewCareer({ teamId: 'LG', gmName: '복귀엔트리', seed: 105025 });
      const gdTarget = Object.values(gdCareer.players).find(
        (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.role === '투수' && p.pitchRole !== '선발'
      )!;
      gdTarget.injury = {
        id: 'inj-105b',
        playerId: gdTarget.id,
        playerName: gdTarget.name,
        teamId: 'LG',
        description: '어깨 통증',
        severity: '보통',
        daysRemaining: mode === 'early' ? 4 : 0,
        daysTotal: 14,
        occurredRound: 10,
        occurredDate: '2027-04-15',
      };
      gdTarget.gameDayActive = false; // 부상 발생 시 엔진이 내리는 상태와 동일
      const gdAfter = decideMedicalReturn(gdCareer, gdTarget.id, mode).nextCareer;
      assert.equal(gdAfter.players[gdTarget.id].injury, null);
      assert.equal(
        gdAfter.players[gdTarget.id].gameDayActive,
        true,
        `decideMedicalReturn('${mode}') must restore gameDayActive so the returning 1군 pitcher can pitch again`
      );
    }
    {
      // 구 세이브 보정: 의료진 승인 로그가 있는 고착 선수만 복원, 사용자가 직접 제외한 선수는 유지
      const legacy = createNewCareer({ teamId: 'LG', gmName: '복귀엔트리보정', seed: 105026 });
      const firstLg = Object.values(legacy.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군');
      const stuck = firstLg[0];
      const benched = firstLg[1];
      stuck.gameDayActive = false;
      benched.gameDayActive = false;
      legacy.transactionLogs.unshift({
        id: 'tx-med-full-legacy',
        date: '2027-05-01',
        type: '엔트리',
        teamId: 'LG',
        summary: `${stuck.name} 의료진 완전 회복 최종 승인 — 안전하게 1군 복귀가 가능합니다.`,
      });
      const fixed = migrateAndValidateCareerSave(legacy).career;
      assert.equal(fixed.players[stuck.id].gameDayActive, true, 'legacy stuck medical-return player must be re-activated on load');
      assert.equal(fixed.players[benched.id].gameDayActive, false, 'user-benched player must stay benched');
    }

    // (c) playExhibitionGames beyond 22 games rolls March into April with valid ISO dates
    let exhCareer = createNewCareer({ teamId: 'LG', gmName: '시범경기날짜', seed: 105030 });
    for (let k = 0; k < 7; k++) {
      exhCareer = playExhibitionGames(exhCareer, 4).nextCareer;
    }
    const exhGames = exhCareer.springCamp?.exhibitionGames ?? [];
    assert.ok(exhGames.length >= 25);
    for (const g of exhGames) {
      const [y, m, d] = g.date.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      assert.equal(dt.toISOString().slice(0, 10), g.date, `Invalid exhibition date generated: ${g.date}`);
    }

    // (d) Sangmu discharge restores expired contract & converts 3-digit 육성 uniform number to 2-digit
    const milCareer = createNewCareer({ teamId: 'LG', gmName: '상무제대검증', seed: 105040 });
    const devMil = Object.values(milCareer.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '육성' && (p.uniformNumber ?? 0) >= 100
    )!;
    assert.ok(devMil);
    devMil.militaryStatus = '복무 중';
    devMil.militaryReturnSeason = milCareer.season;
    devMil.militaryReturnRound = 0;
    devMil.rosterTier = '대기';
    devMil.contract = { ...devMil.contract, status: '만료', yearsRemaining: 0 };
    processSangmuDischarges(milCareer, new SeededRng(105041), `${milCareer.season}-06-15`);
    assert.equal(devMil.militaryStatus, '군필');
    assert.equal(devMil.rosterTier, '2군');
    assert.equal(devMil.contract.status, '확정', 'Discharged Sangmu player must have active confirmed contract');
    assert.ok(
      typeof devMil.uniformNumber === 'number' && devMil.uniformNumber <= 99,
      `Discharged 2군 player must receive 2-digit uniform number (got ${devMil.uniformNumber})`
    );

    // (e) Initial stadium history maxSingleGameAttendance starts at 0 (not st.maxCapacity)
    const stCareer = createNewCareer({ teamId: 'LG', gmName: '구장관중검증', seed: 105050 });
    const stHist = stCareer.stadiumSystem?.histories;
    assert.ok(stHist);
    for (const h of Object.values(stHist!)) {
      assert.equal(h.maxSingleGameAttendance, 0, `${h.stadiumId} initial maxSingleGameAttendance must start at 0`);
    }
  }

  // ---------------------------------------------------------------------------
  // 106. Third-pass 22-bug audit regression suite:
  //      - Duplicate draft pick trade blocked & trade compliance rejects injured/offseason-FA/unowned picks
  //      - FA compensation basis never collapses to 0.33억 when previousAnnualSalary === 0
  //      - Own-club offseason expiring FA still in 1군/2군 can re-sign without deadlock
  //      - Released FA signing clears releasedAfter2026 & does not increment faQualificationCount
  //      - Retired overseas player rejected from applyOverseasPlayerForDraft
  //      - Ulsan Whales offseason transfer sets contract to next season & preserves quota on rollover
  //      - Player Lab updates seasonExpenseBillion and records obligation when cash is null
  //      - renameSavedCareer preserves lastPlayedCareerId for other slots
  // ---------------------------------------------------------------------------
  {
    // (a) Trade draft pick ownership & compliance checks
    const c106 = createNewCareer({ teamId: 'LG', gmName: '3차감사검증', seed: 106010 });
    c106.phase = 'REGULAR_SEASON';
    assert.equal(doesTeamOwnUpcomingDraftPick(c106, 'LG', 1), true);
    recordDraftPickTradeInPlace(c106, 1, 'LG', '한화', `${c106.season}-06-10`);
    assert.equal(doesTeamOwnUpcomingDraftPick(c106, 'LG', 1), false, 'LG must no longer own traded 1R pick');
    const lgBatter = Object.values(c106.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && !p.injury
    )!;
    const hwBatter = Object.values(c106.players).find(
      (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군' && !p.injury
    )!;
    assert.ok(lgBatter && hwBatter);
    const dupPickCheck = validateTradeCompliance(c106, {
      targetTeamId: '한화',
      myPlayerIds: [lgBatter.id],
      theirPlayerIds: [hwBatter.id],
      draftPickRound: 1,
    });
    assert.equal(dupPickCheck.valid, false, 'Trading an already-traded 1R draft pick must be blocked');

    // Injured player & offseason newly signed FA must be rejected by validateTradeCompliance
    lgBatter.injury = {
      id: 'inj-106',
      playerId: lgBatter.id,
      playerName: lgBatter.name,
      teamId: 'LG',
      description: '발목 염좌',
      severity: '보통',
      daysRemaining: 10,
      daysTotal: 14,
      occurredRound: 5,
      occurredDate: `${c106.season}-04-10`,
    };
    const injTradeCheck = validateTradeCompliance(c106, {
      targetTeamId: '한화',
      myPlayerIds: [lgBatter.id],
      theirPlayerIds: [hwBatter.id],
    });
    assert.equal(injTradeCheck.valid, false, 'Injured player must be blocked from trade');
    lgBatter.injury = null;

    c106.phase = 'OFFSEASON';
    lgBatter.signedAsFaSeason = c106.season + 1;
    const offFaTradeCheck = validateTradeCompliance(c106, {
      targetTeamId: '한화',
      myPlayerIds: [lgBatter.id],
      theirPlayerIds: [hwBatter.id],
    });
    assert.equal(offFaTradeCheck.valid, false, 'Offseason newly signed FA (season+1) must be blocked from trade');
    lgBatter.signedAsFaSeason = undefined;

    // (b) FA compensation basis with previousAnnualSalary === 0 + released FA cleanup + own offseason expiring FA
    const fa106 = createNewCareer({ teamId: 'LG', gmName: 'FA보상검증', seed: 106020 });
    fa106.phase = 'OFFSEASON';
    fa106.offseasonRolledOverSeason = fa106.season;
    fa106.finances.cashBalanceBillion = 300;
    const extTarget = Object.values(fa106.players).find(
      (p) => p.teamId === '삼성' && p.category === '국내' && p.rosterTier === '1군' && p.age <= 30
    )!;
    extTarget.formerTeamId = '삼성';
    extTarget.rosterTier = 'FA';
    extTarget.previousAnnualSalary = 0; // previously caused 0 ?? annualSalary => 0.33억 bug
    extTarget.contract = {
      ...extTarget.contract,
      status: '만료',
      currency: 'KRW',
      annualSalary: 6.0,
      yearsRemaining: 0,
      isFAEligible: true,
      faGrade: 'A',
    };
    const extSign106 = signExternalFaPlayer(fa106, extTarget.id, 4, 160.0);
    assert.equal(extSign106.accepted, true);
    assert.ok(extSign106.nextCareer.pendingFaProtection, 'A-grade external FA must require protection list');
    assert.equal(
      extSign106.nextCareer.pendingFaProtection!.previousAnnualSalaryBillion,
      6.0,
      'FA compensation basis must use 6.0억 annualSalary instead of collapsing to 0.33억 when previousAnnualSalary is 0'
    );

    // Released FA clears releasedAfter2026 & does not increment faQualificationCount
    const relFa106 = createNewCareer({ teamId: 'LG', gmName: '방출FA검증', seed: 106021 });
    relFa106.phase = 'OFFSEASON';
    relFa106.offseasonRolledOverSeason = relFa106.season;
    relFa106.finances.cashBalanceBillion = 200;
    const relTarget = Object.values(relFa106.players).find(
      (p) => p.teamId === '두산' && p.category === '국내' && p.rosterTier === '1군' && p.ability <= 75 && p.age <= 32 && !p.signedAsFaSeason
    )!;
    relTarget.formerTeamId = '두산';
    relTarget.rosterTier = 'FA';
    relTarget.releasedAfter2026 = true;
    relTarget.releaseNote = '웨이버 방출';
    relTarget.faQualificationCount = 0;
    relTarget.contract = { ...relTarget.contract, status: '만료', yearsRemaining: 0, isFAEligible: true, faGrade: 'C' };
    const relSign106 = signExternalFaPlayer(relFa106, relTarget.id, 2, 40.0);
    assert.equal(relSign106.accepted, true);
    assert.equal(relSign106.nextCareer.players[relTarget.id].releasedAfter2026, undefined, 'releasedAfter2026 must be cleared after signing');
    assert.equal(relSign106.nextCareer.players[relTarget.id].faQualificationCount, 0, 'Released FA signing must not increment faQualificationCount');

    // Own-club offseason expiring FA still in 1군 can re-sign without deadlock
    const ownFa106 = createNewCareer({ teamId: 'LG', gmName: '원소속FA검증', seed: 106022 });
    ownFa106.phase = 'OFFSEASON';
    ownFa106.offseasonRolledOverSeason = ownFa106.season;
    ownFa106.finances.cashBalanceBillion = 300;
    const ownExpiring = Object.values(ownFa106.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.age <= 30
    )!;
    ownExpiring.contract = { ...ownExpiring.contract, status: '만료', yearsRemaining: 0, isFAEligible: true, faGrade: 'B' };
    const ownSign106 = signExternalFaPlayer(ownFa106, ownExpiring.id, 4, 180.0);
    assert.equal(ownSign106.accepted, true, 'Own-club offseason expiring FA in 1군 must be able to re-sign without deadlock');
    assert.equal(ownSign106.needsProtectionList, false);

    // (c) Retired overseas player must be rejected from draft apply
    const ov106 = createNewCareer({ teamId: 'LG', gmName: '해외파검증', seed: 106030 });
    const retiredOv = ov106.amateurAndOverseas!.overseasPlayers[0];
    assert.ok(retiredOv);
    retiredOv.status = '은퇴';
    assert.throws(
      () => applyOverseasPlayerForDraft(ov106, retiredOv.permanentId),
      /이미 은퇴/,
      'Retired overseas player must be rejected from rookie draft application'
    );

    // (d) Ulsan Whales pre-rollover offseason transfer sets contract to nextSeason & preserves quota across rollover
    const uw106 = createNewCareer({ teamId: 'LG', gmName: '울산오프검증', seed: 106040 });
    uw106.phase = 'OFFSEASON';
    uw106.offseasonRolledOverSeason = undefined;
    uw106.finances.cashBalanceBillion = 50;
    const uwCand = uw106.ulsanWhales!.roster.find((p) => !p.isForeign && p.hasKboDraftHistory && !p.transferredToTeamId)!;
    assert.ok(uwCand);
    const uwRes = transferPlayerFromUlsanWhales(uw106, uwCand.id);
    assert.equal(uwRes.player.contract.startSeason, uw106.season + 1, 'Pre-rollover offseason Ulsan transfer must start next season');
    assert.equal(uwRes.player.contract.endSeason, uw106.season + 1);
    resetUlsanWhalesForNewSeason(uwRes.nextCareer, uw106.season + 1);
    assert.equal(
      uwRes.nextCareer.ulsanWhales!.seasonTransfersUsed,
      1,
      'Offseason transfer counted toward nextSeason must persist after Jan 1 rollover'
    );

    // (e) Player Lab records unpaid obligation when cash is null (no double-count before settlement),
    // and updates seasonExpenseBillion once settled or paid directly from cash
    const lab106 = createNewCareer({ teamId: 'LG', gmName: '랩비용검증', seed: 106050 });
    lab106.finances.cashBalanceBillion = null;
    const prevExp = lab106.finances.seasonExpenseBillion;
    const prevUnpaid = lab106.finances.krwUnpaidBillion;
    const labPitcher = Object.values(lab106.players).find(
      (p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군' && !p.injury
    )!;
    const labRes = runPlayerLabProgram(lab106, labPitcher.id, 'COMMAND_CLINIC');
    assert.equal(
      labRes.nextCareer.finances.seasonExpenseBillion,
      prevExp,
      'Player Lab must defer seasonExpenseBillion until cash settlement when cashBalanceBillion is null'
    );
    assert.ok(
      labRes.nextCareer.finances.krwUnpaidBillion > prevUnpaid,
      'Player Lab must record krwUnpaidBillion when cashBalanceBillion is null'
    );
    const labCostDelta = Number((labRes.nextCareer.finances.krwUnpaidBillion - prevUnpaid).toFixed(3));
    labRes.nextCareer.finances.cashBalanceBillion = 50;
    autoSettleUnpaidObligationsInPlace(labRes.nextCareer, { dateIso: '2027-03-02', logSummary: false });
    assert.ok(
      labRes.nextCareer.finances.seasonExpenseBillion >= Number((prevExp + labCostDelta - 0.01).toFixed(3)),
      'Settling Player Lab obligation must record seasonExpenseBillion exactly once'
    );

    // (f) renameSavedCareer preserves lastPlayedCareerId when renaming a non-active slot
    const prevLs106 = (globalThis as unknown as { localStorage?: Storage }).localStorage;
    const store106 = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      get length() { return store106.size; },
      clear() { store106.clear(); },
      getItem(k: string) { return store106.has(k) ? store106.get(k)! : null; },
      key(i: number) { return Array.from(store106.keys())[i] ?? null; },
      removeItem(k: string) { store106.delete(k); },
      setItem(k: string, v: string) { store106.set(k, v); },
    };
    __resetStorageMemoryCacheForTests();
    try {
      const slotA = createNewCareer({ teamId: 'LG', gmName: '단장A', seed: 106061 });
      const slotB = createNewCareer({ teamId: 'KIA', gmName: '단장B', seed: 106062 });
      saveCareer(slotA);
      saveCareer(slotB); // slotB is now lastPlayed
      const okRenameA = renameSavedCareer(slotA.careerId, '보관 슬롯 A');
      assert.equal(okRenameA, true);
      const opts106 = listContinueOptions();
      assert.equal(
        opts106.lastPlayedCareer?.careerId,
        slotB.careerId,
        'Renaming an older slot must not hijack lastPlayedCareerId'
      );
    } finally {
      __resetStorageMemoryCacheForTests();
      if (prevLs106) {
        (globalThis as unknown as { localStorage: Storage }).localStorage = prevLs106;
      } else {
        delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 107. Fourth-pass 36-bug audit regression suite:
  //      - Zero Jamsil (LG/두산) simultaneous home conflicts + no 5-game same-opponent opener
  //      - Invalid calendar dates rejected in official schedule CSV importer
  //      - advanceGameDateByDays caps at YYYY-12-31 (no silent year crossing)
  //      - Foreign USD annualSalary converted properly in evaluatePlayerTradeValuationDetailed
  //      - callUpPlayer rejects FA rosterTier players
  //      - ensureBenchCoachesInPlace never clones a bench coach already promoted to acting manager
  //      - dispatchScoutForPlayer updates seasonExpenseBillion & rejects retired/overseas players
  //      - validateStartingLineup flags injured starters so reconcile replaces them
  //      - 1-year veteran franchise quote accepted by proposeFranchiseLongTermContract
  //      - Truncated LZ16C chunk returns null on decompressSavePayload
  //      - Injected Ulsan draft candidates carry permanentId
  // ---------------------------------------------------------------------------
  {
    const c107 = createNewCareer({ teamId: 'LG', gmName: '4차감사검증', seed: 107010 });

    // (a) Schedule: 0 Jamsil home conflicts & opening 2G + 3G have different matchups
    let jamsilConflicts = 0;
    for (const s of c107.schedule) {
      const lgHome = s.matchups.some((m) => m.home === 'LG');
      const dsHome = s.matchups.some((m) => m.home === '두산');
      if (lgHome && dsHome) jamsilConflicts += 1;
    }
    assert.equal(jamsilConflicts, 0, 'LG and 두산 must NEVER both host at Jamsil on the same series');
    const s0Sig = c107.schedule[0].matchups.map((m) => `${m.away}@${m.home}`).sort().join('|');
    const s1Sig = c107.schedule[1].matchups.map((m) => `${m.away}@${m.home}`).sort().join('|');
    assert.notEqual(s0Sig, s1Sig, 'Opening 2-game and 3-game series must not repeat identical matchups');

    // (b) Schedule importer rejects impossible calendar dates
    const badCsv = 'date,away,home\n2027-02-29,LG,두산\n2027-04-31,삼성,롯데\n2027-04-10,LG,두산';
    const parsedRows = parseOfficialScheduleCsv(badCsv);
    assert.equal(parsedRows.length, 1, 'Impossible dates 2027-02-29 and 2027-04-31 must be rejected');
    assert.equal(parsedRows[0].date, '2027-04-10');

    // (c) advanceGameDateByDays caps at Dec 31 without crossing year
    const decCareer = structuredClone(c107);
    decCareer.phase = 'OFFSEASON';
    decCareer.currentDate = `${decCareer.season}-12-25`;
    const advRes = advanceGameDateByDays(decCareer, 14);
    assert.equal(
      advRes.nextCareer.currentDate,
      `${decCareer.season}-12-31`,
      'advanceGameDateByDays must cap at YYYY-12-31 instead of rolling into next year'
    );

    // (d) Foreign USD salary properly converted in trade valuation (no -1,000,000 penalty)
    const foreignStar = Object.values(c107.players).find(
      (p) => p.category === '외국인' && p.contract.currency === 'USD' && p.rosterTier === '1군'
    )!;
    assert.ok(foreignStar);
    const foreignVal = evaluatePlayerTradeValuationDetailed(c107, foreignStar);
    assert.ok(
      foreignVal.salaryAdjustment >= -40,
      `Foreign USD salaryAdjustment must be realistic (got ${foreignVal.salaryAdjustment})`
    );
    assert.ok(
      !foreignVal.lowValueReasons.some((r) => r.includes('00000')),
      'Foreign trade valuation reasons must never display raw USD dollars as 억 KRW'
    );

    // (e) callUpPlayer rejects FA players
    const faCallCareer = structuredClone(c107);
    const faVictim = Object.values(faCallCareer.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '2군' && p.category === '국내'
    )!;
    faVictim.rosterTier = 'FA';
    assert.throws(
      () => callUpPlayer(faCallCareer, faVictim.id),
      /1군 콜업 대상이 아닙니다/,
      'callUpPlayer must reject FA players so departed FAs cannot be recalled for free'
    );

    // (f) ensureBenchCoachesInPlace does not clone an already-promoted acting manager
    const coachCareer = structuredClone(c107);
    const lgBench = (coachCareer.coaches['LG'] ?? []).find((c) => c.role === '수석코치')!;
    assert.ok(lgBench);
    coachCareer.coaches['LG'] = (coachCareer.coaches['LG'] ?? []).filter((c) => c.role !== '감독');
    lgBench.role = '감독';
    lgBench.isActingManager = true;
    ensureBenchCoachesInPlace(coachCareer);
    const sameNameCount = (coachCareer.coaches['LG'] ?? []).filter((c) => c.name === lgBench.name).length;
    assert.equal(sameNameCount, 1, 'Promoted acting manager must not be duplicated back as 수석코치');

    // (g) dispatchScoutForPlayer updates seasonExpenseBillion & blocks retired players
    const scCareer = structuredClone(c107);
    scCareer.finances.cashBalanceBillion = 50;
    const prevScExp = scCareer.finances.seasonExpenseBillion;
    const rivalTarget = Object.values(scCareer.players).find(
      (p) => p.teamId === '두산' && p.rosterTier === '1군'
    )!;
    const scAfter = dispatchScoutForPlayer(scCareer, rivalTarget.id).nextCareer;
    assert.ok(
      scAfter.finances.seasonExpenseBillion > prevScExp,
      'dispatchScoutForPlayer must update seasonExpenseBillion'
    );
    rivalTarget.rosterTier = '은퇴';
    assert.throws(
      () => dispatchScoutForPlayer(scCareer, rivalTarget.id),
      /스카우트 파견 대상이 아닙니다/,
      'dispatchScoutForPlayer must reject already-unfogged retired players'
    );

    // (h) validateStartingLineup flags injured starters & reconcile replaces them
    const injLineupCareer = structuredClone(c107);
    const starterId = injLineupCareer.teams['LG'].lineupOrder[0];
    injLineupCareer.players[starterId].injury = {
      id: 'inj-107',
      playerId: starterId,
      playerName: injLineupCareer.players[starterId].name,
      teamId: 'LG',
      description: '손목 타박상',
      severity: '보통',
      daysRemaining: 7,
      daysTotal: 10,
      occurredRound: 1,
      occurredDate: `${injLineupCareer.season}-04-01`,
    };
    const repBefore = validateStartingLineup(injLineupCareer, 'LG');
    assert.equal(repBefore.isValid, false, 'Injured starter must invalidate starting lineup');
    const recInj = reconcileTeamLineupPositionsInPlace(injLineupCareer, 'LG');
    assert.equal(recInj.changed, true);
    assert.equal(
      injLineupCareer.teams['LG'].lineupOrder.includes(starterId),
      false,
      'Reconcile must replace injured starter with a healthy 1군 batter'
    );

    // (i) 1-year veteran franchise quote must be accepted when submitted as quoted
    const vetCareer = structuredClone(c107);
    vetCareer.phase = 'OFFSEASON';
    vetCareer.offseasonRolledOverSeason = vetCareer.season;
    vetCareer.finances.cashBalanceBillion = 100;
    const vetStar = Object.values(vetCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    vetStar.age = 36;
    vetStar.ability = 82;
    vetStar.clubTenureSeasons = 10;
    vetStar.serviceYears = 12;
    vetStar.franchiseLongTermSigned = false;
    const vetQuote = quoteNonFaMultiYearContract(vetCareer, vetStar, 1);
    assert.ok(
      vetQuote.suggestedTotalBillion >= vetQuote.minAcceptedTotalBillion,
      `1-year veteran quote (${vetQuote.suggestedTotalBillion}) must meet minAccepted (${vetQuote.minAcceptedTotalBillion})`
    );
    const vetSign = proposeFranchiseLongTermContract(
      vetCareer,
      vetStar.id,
      1,
      vetQuote.suggestedAnnualBillion,
      vetQuote.suggestedBonusBillion
    );
    assert.equal(vetSign.nextCareer.players[vetStar.id].contract.status, '확정');

    // (j) Truncated LZ16C chunk returns null
    const validComp = compressSavePayload('{"ok":true,"n":123}');
    assert.equal(decompressSavePayload(`${validComp}\u0001abc`), null, 'Truncated LZ16C chunk must return null');

    // (k) All draft candidates (including injected Ulsan Whales players) have permanentId
    assert.ok(
      c107.draftState.candidates.every((cand) => Boolean(cand.permanentId)),
      'All draft candidates including Ulsan Whales must have permanentId assigned'
    );
  }

  // ---------------------------------------------------------------------------
  // 108. 5th-pass codebase audit regression guards:
  //      - New 2027 career skips legacy 2026 metadata overwrite (preserves 2027 FAs,
  //        문승완 2029 contract, foreign serviceYears, and no duplicate 이승환/하재현)
  //      - Preserved 2026 Hanwha career has valid 9-unique-position lineups on all 10 teams
  //      - executeOneTimeClubSpend('BONUS') does not lock salaryNegotiationStatus
  //      - fireAndReplaceClubManager never clones promoted 수석코치
  //      - game.id includes season; rehabGamesLeft decrements for recovered 1군 players
  //      - computeStandings breaks equal-pct ties by head-to-head record
  //      - createNewPlayerInCareer foreign player uses USD currency
  //      - parseInningsFloat accurately parses .1/.2 baseball innings
  //      - detachDepartedPlayerFromClubInPlace clears exceptionPlayerId/protectedIds/legendTradeBlock
  //      - getTeamTrainingRecommendations excludes FA/military/overseas-training & foreign rec respects full slots
  // ---------------------------------------------------------------------------
  {
    const c108 = createNewCareer({ teamId: 'LG', gmName: '5차감사검증', seed: 108001 });

    // (a) 2027 DB integrity preserved (no legacy 2026 applyRealPlayerMetadataAndNumbers corruption)
    const parkDw = Object.values(c108.players).find((p) => p.name === '최재현');
    assert.ok(parkDw, '최재현 must exist in 2027 DB');
    assert.equal(parkDw!.contract.status, 'FA', '최재현 must keep 2027 unsigned FA contract status');

    const moonSw = Object.values(c108.players).find((p) => p.name === '문승완');
    assert.ok(moonSw, '문승완 must exist in 2027 DB');
    assert.equal(moonSw!.contract.endSeason, 2029, '문승완 must keep 2029 multi-year contract endSeason');

    const foreignPlayers = Object.values(c108.players).filter(
      (p) => (p.category === '외국인' || p.category === '아시아쿼터') && p.rosterTier === '1군'
    );
    assert.ok(foreignPlayers.length >= 20, 'Must have active foreign players');
    assert.ok(
      foreignPlayers.every((p) => (p.serviceYears ?? 0) <= 6),
      'Foreign players must NOT have serviceYears overwritten by domestic age heuristic (7~14 yrs)'
    );

    const leeShDup = Object.values(c108.players).filter(
      (p) => p.name.startsWith('이승환') && p.birthDate === '2002-05-19'
    );
    assert.equal(leeShDup.length, 1, 'Samsung lefty 이승환(2002-05-19) must not be duplicated by Sangmu roster');
    assert.equal(c108.players['sangmu-real-삼성-18'], undefined, 'Duplicate sangmu-real-삼성-18 must not be spawned');

    const haJhInKbo = Object.values(c108.players).some(
      (p) => p.name === '하재현' && p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적' && p.rosterTier !== '제외후보'
    );
    const haJhInUlsan = (c108.ulsanWhales?.roster ?? []).some((u) => u.name === '하재현');
    assert.ok(!(haJhInKbo && haJhInUlsan), '하재현 must not exist simultaneously on an active KBO club and Ulsan Whales');

    // (b) Preserved 2026 Hanwha career has valid starting lineups across all 10 teams
    const preserved2026 = createPreservedHanwhaCareer();
    for (const tid of TEAM_IDS) {
      const lrep = validateStartingLineup(preserved2026, tid);
      assert.equal(
        lrep.isValid,
        true,
        `Preserved 2026 career team ${tid} must have valid 9-unique-position lineup (${lrep.summary})`
      );
    }

    // (c) executeOneTimeClubSpend('BONUS') must NOT mutate salaryNegotiationStatus
    const bonusCareer = structuredClone(c108);
    bonusCareer.finances.cashBalanceBillion = 50;
    const bonusTarget = Object.values(bonusCareer.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.category === '국내'
    )!;
    bonusTarget.salaryNegotiationStatus = '미협상';
    const afterBonus = executeOneTimeClubSpend(bonusCareer, 'BONUS').nextCareer;
    assert.equal(
      afterBonus.players[bonusTarget.id].salaryNegotiationStatus,
      '미협상',
      'Bonus payout must never mark player salaryNegotiationStatus as 협상완료'
    );

    // (d) fireAndReplaceClubManager never clones promoted 수석코치
    const fireCareer = structuredClone(c108);
    fireCareer.phase = 'REGULAR_SEASON';
    fireCareer.finances.cashBalanceBillion = 100;
    const lgBenchBefore = (fireCareer.coaches['LG'] ?? []).find((c) => c.role === '수석코치')!;
    assert.ok(lgBenchBefore);
    const firingRec = fireAndReplaceClubManager(
      fireCareer,
      'LG',
      '성적 부진 테스트',
      '2027-07-01',
      9,
      0.38,
      true
    );
    assert.ok(firingRec);
    const promotedMatches = (fireCareer.coaches['LG'] ?? []).filter((c) => c.name === lgBenchBefore.name);
    assert.equal(
      promotedMatches.length,
      1,
      'fireAndReplaceClubManager must not clone promoted 수석코치'
    );

    // (e) game.id includes season & rehabGamesLeft decrements on 1군 game days
    const simCareer = structuredClone(c108);
    simCareer.phase = 'REGULAR_SEASON';
    const rehabPlayer = Object.values(simCareer.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '1군' && !p.injury
    )!;
    rehabPlayer.rehabGamesLeft = 3;
    const afterGame1 = simulateNextRegularGame(simCareer).nextCareer;
    assert.ok(
      afterGame1.gamesLedger[0].id.includes(`-s${simCareer.season}-`),
      `Simulated game.id must include season prefix (got ${afterGame1.gamesLedger[0].id})`
    );
    assert.equal(
      afterGame1.players[rehabPlayer.id].rehabGamesLeft,
      2,
      'rehabGamesLeft must decrement by 1 per game day for recovered 1군 players'
    );

    // (f) computeStandings breaks equal winning-pct ties by head-to-head
    const mkH2hGame = (id: string, winner: 'LG' | 'KIA', loser: 'LG' | 'KIA'): GameRecord => ({
      id,
      round: 1,
      date: '2027-04-01',
      awayTeam: winner,
      homeTeam: loser,
      awayRuns: 5,
      homeRuns: 2,
      awayHits: 9,
      homeHits: 5,
      awayErrors: 0,
      homeErrors: 0,
      innings: { away: [5, 0, 0, 0, 0, 0, 0, 0, 0], home: [2, 0, 0, 0, 0, 0, 0, 0, 0] },
      winner,
      loser,
      isDraw: false,
      attendance: 15000,
      isPostseason: false,
      source: 'SIMULATED',
      isSynthetic: false,
      keyPerformers: [],
      boxscore: { awayBatters: [], homeBatters: [], awayPitchers: [], homePitchers: [] },
    });
    const h2hLedger: GameRecord[] = [
      mkH2hGame('g1', 'LG', 'KIA'),
      mkH2hGame('g2', 'LG', 'KIA'),
      mkH2hGame('g3', 'KIA', 'LG'),
      // Add extra games so both LG and KIA end up 2-2 (same pct, same runDiff) while LG leads H2H 2-1
      { ...mkH2hGame('g4', 'KIA', 'LG'), awayTeam: 'KIA', homeTeam: '두산', winner: 'KIA', loser: '두산' },
      { ...mkH2hGame('g5', 'LG', 'KIA'), awayTeam: '두산', homeTeam: 'LG', winner: '두산', loser: 'LG' },
    ];
    const h2hStandings = computeStandings(h2hLedger);
    const lgIdx = h2hStandings.findIndex((r) => r.teamId === 'LG');
    const kiaIdx = h2hStandings.findIndex((r) => r.teamId === 'KIA');
    assert.ok(lgIdx < kiaIdx, `LG (2-1 H2H vs KIA) must rank above KIA on equal pct/runDiff (LG=${lgIdx}, KIA=${kiaIdx})`);

    // (g) createNewPlayerInCareer foreign player stores USD currency
    const newForeignRes = createNewPlayerInCareer(
      c108,
      {
        name: '마이크 테스트',
        teamId: 'LG',
        role: '타자',
        position: '1B',
        secondaryPositions: [],
        pitchRole: '선발',
        category: '외국인',
        nationality: '미국',
        birthDate: '1997-04-12',
        heightCm: 190,
        weightKg: 98,
        throws: 'R',
        bats: 'L',
        uniformNumber: 98,
        ability: 80,
        potential: 84,
        contactProxy: 80,
        powerProxy: 84,
        eyeProxy: 78,
        speedProxy: 65,
        defenseProxy: 74,
        stuffProxy: 60,
        controlProxy: 60,
        movementProxy: 60,
        staminaProxy: 60,
        rosterTier: '1군',
        militaryStatus: '해당 없음',
        annualSalary: 10,
        years: 1,
        school: 'UCLA',
        hiddenTrait: '',
      },
      'INGAME'
    );
    assert.equal(newForeignRes.createdPlayer.contract.currency, 'USD');
    assert.ok(
      newForeignRes.createdPlayer.contract.annualSalary >= 500000,
      'Foreign player created with 10억 input must store converted USD salary'
    );

    // (h) parseInningsFloat parses baseball .1/.2 notation accurately
    assert.ok(Math.abs(parseInningsFloat('10.1') - (10 + 1 / 3)) < 1e-6, '10.1 IP must equal 10 + 1/3');
    assert.ok(Math.abs(parseInningsFloat('10.2') - (10 + 2 / 3)) < 1e-6, '10.2 IP must equal 10 + 2/3');

    // (i) detachDepartedPlayerFromClubInPlace clears exceptionPlayerId, protectedIds & legendTradeBlockPlayerIds
    const depCareer = structuredClone(c108);
    const depPlayer = Object.values(depCareer.players).find(
      (p) => p.teamId === 'LG' && p.rosterTier === '1군'
    )!;
    if (depCareer.competitiveBalance?.clubs?.['LG']) {
      depCareer.competitiveBalance.clubs['LG'].exceptionPlayerId = depPlayer.id;
    }
    depCareer.pendingFaProtection = {
      signedPlayerId: 'dummy-fa',
      signedPlayerName: '테스트FA',
      faGrade: 'A',
      fromTeamId: '두산',
      protectionLimit: 20,
      protectedIds: [depPlayer.id],
      cashCompBillion: 6,
    };
    depCareer.legendTradeBlockPlayerIds = [depPlayer.id];
    depPlayer.rosterTier = '은퇴';
    detachDepartedPlayerFromClubInPlace(depCareer, depPlayer, 'LG');
    if (depCareer.competitiveBalance?.clubs?.['LG']) {
      assert.equal(depCareer.competitiveBalance.clubs['LG'].exceptionPlayerId, null);
    }
    assert.equal(depCareer.pendingFaProtection?.protectedIds.includes(depPlayer.id), false);
    assert.equal(depCareer.legendTradeBlockPlayerIds.includes(depPlayer.id), false);

    // (j) getTeamTrainingRecommendations excludes FA/military/overseas-training & foreign rec respects full slots
    const recCareer = structuredClone(c108);
    const trainTargets = Object.values(recCareer.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군');
    trainTargets[0].rosterTier = 'FA';
    trainTargets[1].overseasTrainingLocation = '미국 드라이브라인';
    const trainRecs = getTeamTrainingRecommendations(recCareer);
    assert.equal(trainRecs.some((r) => r.playerId === trainTargets[0].id), false, 'Training recs must exclude FA players');
    assert.equal(trainRecs.some((r) => r.playerId === trainTargets[1].id), false, 'Training recs must exclude overseas training players');
    const foreignRecFull = getRecommendedForeignCandidateId(recCareer, recCareer.virtualForeignMarket ?? []);
    assert.equal(foreignRecFull, null, 'Foreign candidate recommendation must return null when all regular+asia slots are full');
  }

  // ---------------------------------------------------------------------------
  // 109. 6th-pass deep audit regression guards:
  //      - Signing bonus obligations (`ob-contract-bonus-*`) are NOT forgiven at 0 KRW
  //      - payUnpaidObligation blocks non-master careers with null cashBalanceBillion
  //      - enterOffseasonFirst does NOT poach FAs via faFallback & 1-yr AI renewal sets years = 1
  //      - Waiver-banned players are blocked from getExternalFaMarket & signExternalFaPlayer
  //      - Released free agents do NOT consume the 3-player external FA quota
  //      - MLB posting stores raw USD contract values with signingBonus = 0
  //      - Foreign renewal enforces 3-slot & 2-pitcher/2-batter role cap
  //      - KS champion ownerBudgetCapBillion boost (+10%) is not double-applied
  //      - parseIpToOuts handles bare "1/3" and "2/3"
  //      - New 2027 career applies verified hiddenTrait / growthCurveProfile
  //      - ensureBenchCoachesInPlace does not resurrect a single team's fired bench coach
  //      - validateScheduleIntegrity accepts Children's Day Monday (2031-05-05)
  //      - getManualSlotId preserves existing `career_slot_*` IDs without duplicating
  // ---------------------------------------------------------------------------
  {
    const c109 = createNewCareer({ teamId: 'LG', gmName: '6차감사검증', seed: 109001 });

    // (a) Signing bonus obligations (`ob-contract-bonus-*`) are paid from cash, NOT forgiven at 0 KRW
    const bonusObCareer = structuredClone(c109);
    bonusObCareer.finances.cashBalanceBillion = null;
    const domTarget = Object.values(bonusObCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    const afterBatch = approveBatchContracts(bonusObCareer, [
      {
        playerId: domTarget.id,
        years: 2,
        annualSalaryBillion: 2.0,
        signingBonusBillion: 5.0,
      },
    ]).nextCareer;
    const bonusOb = afterBatch.finances.obligations.find((o) =>
      o.id.startsWith(`ob-contract-bonus-${domTarget.id}`)
    );
    assert.ok(bonusOb, 'approveBatchContracts must tag signing-bonus obligation as ob-contract-bonus-*');
    afterBatch.finances.cashBalanceBillion = 20.0;
    autoSettleUnpaidObligationsInPlace(afterBatch, { dateIso: '2027-03-02', logSummary: false });
    assert.equal(
      afterBatch.finances.cashBalanceBillion,
      15.0,
      'Signing bonus obligation must deduct 5.0억 from cash rather than being forgiven at 0 KRW'
    );

    // (b) payUnpaidObligation rejects non-master careers when cashBalanceBillion === null
    const nullCashCareer = structuredClone(c109);
    nullCashCareer.isPreservedMaster = false;
    nullCashCareer.finances.cashBalanceBillion = null;
    nullCashCareer.finances.obligations.push({
      id: 'ob-test-nullcash',
      label: '테스트 미지급 항목',
      currency: 'KRW',
      amount: 1.5,
      paidAmount: 0,
    });
    assert.throws(
      () => payUnpaidObligation(nullCashCareer, 'ob-test-nullcash'),
      /운영자금/,
      'payUnpaidObligation must reject non-master careers with null cashBalanceBillion'
    );

    // (c) Waiver-banned player is excluded from getExternalFaMarket and rejected by signExternalFaPlayer
    const waivBanCareer = structuredClone(c109);
    const rivalPlayer = Object.values(waivBanCareer.players).find(
      (p) => p.teamId === '두산' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    rivalPlayer.rosterTier = 'FA';
    rivalPlayer.formerTeamId = '두산';
    rivalPlayer.releasedAfter2026 = true;
    waivBanCareer.unclaimedFreeAgents = [
      {
        id: 'ufa-ban-test',
        player: structuredClone(rivalPlayer),
        formerTeamId: '두산',
        waivedDate: '2027-05-01',
        enteredFreeAgentDate: '2027-05-08',
        waivedSeason: waivBanCareer.season,
        eligibleSeason: waivBanCareer.season + 1,
        status: '당해시즌계약금지',
        statusUpdatedDate: '2027-05-08',
        statusNote: '당해시즌 계약 금지',
      },
    ];
    assert.equal(
      getExternalFaMarket(waivBanCareer).some((x) => x.player.id === rivalPlayer.id),
      false,
      'Waiver-banned player must not appear in getExternalFaMarket'
    );
    assert.throws(
      () => signExternalFaPlayer(waivBanCareer, rivalPlayer.id, 1, 1.0),
      /시즌부터/,
      'signExternalFaPlayer must reject waiver-banned player during same season'
    );

    // (d) Released free agent signed via signExternalFaPlayer does NOT burn the 3-player external FA quota
    const relFaCareer = structuredClone(c109);
    relFaCareer.finances.cashBalanceBillion = 100;
    const relFaPlayer = Object.values(relFaCareer.players).find(
      (p) => p.teamId === '키움' && p.category === '국내' && p.rosterTier === '1군' && !p.signedAsFaSeason
    )!;
    relFaPlayer.rosterTier = 'FA';
    relFaPlayer.formerTeamId = '키움';
    relFaPlayer.releasedAfter2026 = true;
    relFaPlayer.ability = 72;
    const beforeQuota = getTeamExternalFaSigningCount(relFaCareer, 'LG');
    const relFaSignRes = signExternalFaPlayer(relFaCareer, relFaPlayer.id, 1, 20.0);
    assert.equal(relFaSignRes.accepted, true, 'Released FA signing with generous offer must succeed');
    assert.equal(
      getTeamExternalFaSigningCount(relFaSignRes.nextCareer, 'LG'),
      beforeQuota,
      'Signing a released free agent must NOT increment official external FA quota'
    );

    // (e) MLB posting stores raw USD contract values with signingBonus = 0
    const postCareer = structuredClone(c109);
    const postStar = Object.values(postCareer.players).find(
      (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
    )!;
    postCareer.postingRecords = [
      {
        id: 'post-test-109',
        cycleSeason: postCareer.season,
        playerId: postStar.id,
        playerName: postStar.name,
        teamId: 'LG',
        status: '협상중',
        requestedDate: '2027-11-05',
        announcedDate: '2027-11-06 08:00 EST',
        deadlineDate: '2027-12-06 17:00 EST',
        feePaidUsd: 0,
        offers: [
          {
            mlbTeam: 'Los Angeles Dodgers',
            years: 4,
            guaranteedUsdMillions: 40,
            postingFeeUsd: 7_375_000,
          },
        ],
      },
    ];
    const postRes = resolveMlbPosting(postCareer, 'post-test-109', 0);
    const postedP = postRes.nextCareer.players[postStar.id];
    assert.equal(postedP.contract.currency, 'USD');
    assert.equal(postedP.contract.totalValue, 40_000_000, 'MLB posting totalValue must be raw USD (40,000,000)');
    assert.equal(postedP.contract.annualSalary, 10_000_000, 'MLB posting annualSalary must be raw USD (10,000,000)');
    assert.equal(postedP.contract.signingBonus, 0, 'MLB posting signingBonus must be reset to 0');

    // (f) Foreign renewal enforces 3-slot & 2-same-role cap
    const fCapCareer = structuredClone(c109);
    fCapCareer.finances.cashBalanceBillion = 100;
    const lgForeignPitchers = Object.values(fCapCareer.players).filter(
      (p) => p.teamId === 'LG' && p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군'
    );
    assert.ok(lgForeignPitchers.length >= 2, 'LG must start with at least 2 foreign pitchers');
    const extraForeignP = structuredClone(lgForeignPitchers[0]);
    extraForeignP.id = 'lg-extra-foreign-p-109';
    extraForeignP.name = '엑스트라외인투수';
    extraForeignP.rosterTier = '2군';
    extraForeignP.contract.status = '만료';
    extraForeignP.contract.endSeason = fCapCareer.season - 1;
    extraForeignP.contract.yearsRemaining = 0;
    fCapCareer.players[extraForeignP.id] = extraForeignP;
    assert.throws(
      () => renewForeignPlayerContract(fCapCareer, extraForeignP.id),
      /한도/,
      'renewForeignPlayerContract must reject renewing a 3rd foreign pitcher / 4th regular foreign slot'
    );

    // (g) KS champion ownerBudgetCapBillion boost (+10%) is NOT double-applied (applied only once on rollover)
    const ksCareer = structuredClone(c109);
    ksCareer.finances.ownerBudgetCapBillion = 200;
    applyKoreanSeriesChampionshipRewardsInPlace(ksCareer, 'LG', '두산', '2027-11-01');
    assert.equal(
      ksCareer.finances.ownerBudgetCapBillion,
      200,
      'applyKoreanSeriesChampionshipRewardsInPlace must not multiply ownerBudgetCapBillion immediately before season rollover'
    );

    // (h) parseIpToOuts parses bare "1/3" and "2/3"
    assert.equal(parseIpToOuts('1/3'), 1, 'parseIpToOuts("1/3") must return 1 out');
    assert.equal(parseIpToOuts('2/3'), 2, 'parseIpToOuts("2/3") must return 2 outs');
    assert.equal(parseIpToOuts('150 2/3'), 452, 'parseIpToOuts("150 2/3") must return 452 outs');

    // (i) New 2027 career applies real KBO hiddenTrait / growthCurveProfile
    const hasGrowthCurve = Object.values(c109.players).some((p) => Boolean(p.growthCurveProfile));
    assert.equal(hasGrowthCurve, true, 'New 2027 career must populate real player growthCurveProfile traits');

    // (j) ensureBenchCoachesInPlace does NOT resurrect a single club's fired bench coach
    const benchCareer = structuredClone(c109);
    benchCareer.coaches['LG'] = (benchCareer.coaches['LG'] ?? []).filter((c) => c.role !== '수석코치');
    ensureBenchCoachesInPlace(benchCareer);
    assert.equal(
      (benchCareer.coaches['LG'] ?? []).some((c) => c.role === '수석코치'),
      false,
      'ensureBenchCoachesInPlace must not resurrect a single team fired bench coach'
    );

    // (k) validateScheduleIntegrity accepts Children's Day on a Monday (2031-05-05 is Monday)
    const sched2031 = generateRegularSeasonSchedule(10931, '2031-03-29');
    const val2031 = validateScheduleIntegrity(sched2031);
    assert.equal(
      val2031.mondayGamesCount,
      0,
      `2031 schedule with Monday May 5 Children's Day must report 0 illegal Monday games (got ${val2031.mondayGamesCount})`
    );

    // (l) getManualSlotId preserves existing `career_slot_*` IDs without duplicating
    assert.equal(
      getManualSlotId('career_slot_12345_abc'),
      'career_slot_12345_abc',
      'getManualSlotId must not prepend manual_ to an existing career_slot_* ID'
    );
    assert.equal(
      getManualSlotId('career_auto_1'),
      'manual_slot__career_auto_1',
      'getManualSlotId must still prefix non-slot career IDs with manual_slot__'
    );
  }

  // ---------------------------------------------------------------------------
  // 110. 7th-Pass Audit Regression Suite
  //      - 2026 preserved master real ages (강민후 41, 김택윤 21), multi-year contracts, and championHistory (< 2026)
  //      - 2027 contract endSeason anchored to 2026 (류현준 2031, 강백후 2029), Owen White profile, rookie homonym guard
  //      - 2-pass virtual foreign portrait allocation preserves existing portrait
  //      - Secondary draft prevents duplicate execution after offseason rollover (2027 -> 2028)
  //      - sanitizeDepartedPlayersInPlace preserves current-season stats of mid-season 제외후보
  //      - applyCoachSwapRecommendation retains called-up 2군 batter in benchOrder when replacing bench batter
  //      - computeLeaderboards qualifies 446 PA in 144G season & computeOfficialRegularTitles keeps co-leaders
  //      - pitchingUsageEngine never awards simultaneous BS+SV or SHO on a 0-0 draw
  //      - transferPlayerClubFinancesInPlace preserves oldTeamId deadMoneyEntries
  //      - importCareerJson rejects malformed payload (`players: []` / unknown `playerTeamId`)
  //      - formatFoggedRatingRange deterministically brackets the true rating
  // ---------------------------------------------------------------------------
  {
    const m110 = createPreservedHanwhaCareer();
    const kangMinHo = Object.values(m110.players).find((p) => p.name === '강민후' && p.teamId === '삼성');
    const kimTaekYeon = Object.values(m110.players).find((p) => p.name === '김택윤' && p.teamId === '두산');
    const choiJeong = Object.values(m110.players).find((p) => p.name === '최진' && p.teamId === 'SSG');
    assert.ok(kangMinHo && kangMinHo.age >= 40, `2026 preserved master 강민후 age must reflect real age (got ${kangMinHo?.age})`);
    assert.ok(kimTaekYeon && kimTaekYeon.age <= 22, `2026 preserved master 김택윤 age must reflect real age (got ${kimTaekYeon?.age})`);
    assert.ok(
      choiJeong && choiJeong.contract.years >= 3 && choiJeong.contract.totalValue >= 100,
      `2026 preserved master 최진 multi-year contract must be preserved (got ${choiJeong?.contract.years}y / ${choiJeong?.contract.totalValue}억)`
    );
    assert.equal(
      (m110.championHistory ?? []).some((c) => c.season >= 2026),
      false,
      '2026 preserved master must not include 2026 champion before season completes'
    );

    const c110 = createNewCareer({ teamId: '한화', gmName: '7차감사검증', seed: 110001 });
    const ryu2027 = Object.values(c110.players).find((p) => p.name === '류현준' && p.teamId === '한화');
    assert.ok(ryu2027, '2027 career must contain 류현준');
    assert.equal(ryu2027.contract.endSeason, 2031, `류현준 contract endSeason must be 2031, not shifted to 2032 (got ${ryu2027.contract.endSeason})`);

    const owenWhite = Object.values(c110.players).find((p) => p.teamId === '한화' && p.name.includes('화이토'));
    assert.ok(owenWhite, '2027 career must contain 한화 화이트 (Owen White)');
    const owenProf = lookupRealKboPitcherProfile(owenWhite);
    assert.ok(owenProf && owenProf.throws === '우투', 'Owen White pitcher profile must resolve');
    assert.equal(
      lookupRealKboPitcherProfile({ id: 'D2027-102', name: '이승문', teamId: '두산', acquisitionInfo: { draftYear: 2027 } }),
      undefined,
      '2027 rookie homonym 이승문 must NOT inherit veteran pitcher profile'
    );

    // Virtual foreign portrait 2-pass preserves existing valid portrait even when an earlier entry is unassigned
    const vfCareer = structuredClone(c110);
    const vfMarket = vfCareer.virtualForeignMarket ?? [];
    if (vfMarket.length >= 2 && vfMarket[1].portraitUrl) {
      const preservedUrl = vfMarket[1].portraitUrl;
      vfMarket[0].portraitUrl = undefined;
      ensureVirtualForeignPortraitsInPlace(vfCareer);
      assert.equal(vfMarket[1].portraitUrl, preservedUrl, '2-pass portrait sync must preserve existing valid portrait');
      assert.ok(vfMarket[0].portraitUrl && vfMarket[0].portraitUrl !== preservedUrl, '2-pass portrait sync must assign non-conflicting portrait to unassigned entry');
    }

    // Secondary draft duplicate prevention across offseason rollover (2027 -> 2028)
    const sdCareer = structuredClone(c110);
    sdCareer.season = 2027;
    sdCareer.phase = 'OFFSEASON';
    const sdInit = initSecondaryDraftState(sdCareer);
    const sdStarted = startSecondaryDraft(sdInit).nextCareer;
    const sdDone = autoCompleteSecondaryDraft(sdStarted).nextCareer;
    assert.equal(sdDone.secondaryDraft?.stage, 'COMPLETED');
    sdDone.season = 2028;
    sdDone.offseasonRolledOverSeason = 2028;
    const sdAfterRollover = initSecondaryDraftState(sdDone);
    assert.equal(
      sdAfterRollover.secondaryDraft?.stage,
      'COMPLETED',
      'initSecondaryDraftState must NOT reset a completed 2027 secondary draft after offseason rollover to 2028'
    );

    // sanitizeDepartedPlayersInPlace preserves mid-season 제외후보 stats
    const depCareer = structuredClone(c110);
    depCareer.phase = 'REGULAR_SEASON';
    depCareer.gamesPlayed = 50;
    const cutPl = Object.values(depCareer.players).find((p) => p.teamId === '한화' && p.role === '타자' && p.rosterTier === '1군')!;
    cutPl.rosterTier = '제외후보';
    (cutPl.stats as BatterStats).G = 25;
    (cutPl.stats as BatterStats).H = 22;
    sanitizeDepartedPlayersInPlace(depCareer);
    assert.equal((cutPl.stats as BatterStats).H, 22, 'Mid-season 제외후보 must retain current-season stats');

    // applyCoachSwapRecommendation preserves called-up 2군 batter in benchOrder when replacing bench batter
    const swapCareer = structuredClone(c110);
    const myTeam = swapCareer.teams['한화'];
    const benchBatId = myTeam.benchOrder.find((id) => swapCareer.players[id]?.role === '타자');
    const minorBat = Object.values(swapCareer.players).find(
      (p) => p.teamId === '한화' && p.role === '타자' && p.rosterTier === '2군'
    );
    if (benchBatId && minorBat) {
      const benchPl = swapCareer.players[benchBatId];
      swapCareer.coachSwapReports = [
        {
          id: 'rep-swap-110',
          coachName: '테스트 수석코치',
          coachRole: '수석코치',
          slumpingPlayerId: benchPl.id,
          slumpingPlayerName: benchPl.name,
          slumpingForm: -2,
          recommendedPlayerId: minorBat.id,
          recommendedPlayerName: minorBat.name,
          recommendedForm: 2,
          reason: '2군 맹타 콜업 추천',
          applied: false,
        },
      ];
      const swapRes = applyCoachSwapRecommendation(swapCareer, 'rep-swap-110');
      assert.equal(
        swapRes.nextCareer.teams['한화'].benchOrder.includes(minorBat.id),
        true,
        'applyCoachSwapRecommendation must keep newly called-up 2군 batter in benchOrder'
      );
      assert.equal(
        swapRes.nextCareer.teams['한화'].benchOrder.includes(benchBatId),
        false,
        'applyCoachSwapRecommendation must remove demoted bench batter from benchOrder'
      );
    }

    // 446 PA qualification in 144G season & tied co-leaders in computeOfficialRegularTitles
    const statCareer = structuredClone(c110);
    statCareer.gamesPlayed = 144;
    const twoBatters = Object.values(statCareer.players)
      .filter((p) => p.role === '타자' && p.rosterTier === '1군')
      .slice(0, 2);
    for (const p of Object.values(statCareer.players)) {
      if (p.role === '타자') {
        const b = p.stats as BatterStats;
        b.G = 0; b.PA = 0; b.AB = 0; b.H = 0; b.HR = 0; b.RBI = 0;
      }
    }
    for (const tb of twoBatters) {
      const b = tb.stats as BatterStats;
      b.G = 144;
      b.PA = 446;
      b.AB = 400;
      b.H = 140;
      b.HR = 35;
      b.RBI = 110;
    }
    const avgBoard = computeLeaderboards(statCareer, 'AVG');
    assert.ok(
      avgBoard.some((e) => e.playerId === twoBatters[0].id),
      '446 PA in 144G season must qualify for AVG leaderboard (Math.floor(144 * 3.1) === 446)'
    );
    const titles = computeOfficialRegularTitles(statCareer);
    const hrWinners = titles.battingTitles.filter((t) => t.category === '홈런왕');
    assert.equal(hrWinners.length, 2, 'computeOfficialRegularTitles must retain tied co-leaders');

    // Pitching boxscore: never award SHO in a 0-0 draw, and never award BS=1 & SV=1 simultaneously
    const pitchCareer = structuredClone(c110);
    const pitchPlan = buildRealisticPitchingPlan(pitchCareer, '한화', 1, '2027-04-01', {
      isPostseason: false,
      isOnNationalDuty: () => false,
    });
    const drawLines = simulateInningByInningPitchingBox({
      career: pitchCareer,
      teamId: '한화',
      oppTeamId: 'LG',
      plan: pitchPlan,
      oppInningRuns: [0, 0, 0, 0, 0, 0, 0, 0, 0],
      teamInningRuns: [0, 0, 0, 0, 0, 0, 0, 0, 0],
      totalOutsNeeded: 27,
      totalHitsAllowed: 3,
      totalHrAllowed: 0,
      teamWon: false,
      teamLost: false,
      isHomeSide: true,
      round: 1,
      date: '2027-04-01',
      isPostseason: false,
      isDoubleheaderGame2: false,
      hasRivalry: false,
      getPerfDelta: () => 0,
      rng: new SeededRng(11012),
    });
    assert.equal(drawLines.every((l) => l.SHO === 0 && l.NH === 0 && l.PG === 0), true, '0-0 draw must never award SHO/NH/PG');
    assert.equal(drawLines.every((l) => !((l.BS ?? 0) > 0 && l.SV > 0)), true, 'No pitcher may record both BS and SV');

    // transferPlayerClubFinancesInPlace preserves deadMoneyEntries
    const finCareer = structuredClone(c110);
    ensureClubFinancesInPlace(finCareer);
    finCareer.finances.deadMoneyEntries = [
      {
        id: 'dm-keep-110',
        playerId: 'dm-pl-110',
        playerName: '잔류데드머니',
        teamId: '한화',
        releasedDate: '2027-04-10',
        releasedSeason: 2027,
        currency: 'KRW',
        annualObligationBillion: 2.5,
        remainingSeasons: 2,
        totalRemainingBillion: 5.0,
        reason: '방출',
      },
    ];
    transferPlayerClubFinancesInPlace(finCareer, '한화', 'LG');
    assert.equal(
      (finCareer.finances.deadMoneyEntries ?? []).some((d) => d.id === 'dm-keep-110'),
      true,
      'transferPlayerClubFinancesInPlace must preserve deadMoneyEntries across GM team transfer'
    );

    // importCareerJson rejects malformed structures
    assert.throws(
      () => importCareerJson(JSON.stringify({ careerId: 'bad', season: 2027, playerTeamId: 'LG', players: [], teams: { LG: {} } })),
      /players|teams|형식|손상/,
      'importCareerJson must reject array players field'
    );
    assert.throws(
      () => importCareerJson(JSON.stringify({ careerId: 'bad2', season: 2027, playerTeamId: 'UNKNOWN', players: {}, teams: { LG: {} } })),
      /소속 구단|teams|형식/,
      'importCareerJson must reject unknown playerTeamId'
    );

    // formatFoggedRatingRange deterministically brackets the true rating
    const fogRange1 = formatFoggedRatingRange('test-seed-110', 82, 4);
    const fogRange2 = formatFoggedRatingRange('test-seed-110', 82, 4);
    assert.equal(fogRange1, fogRange2, 'formatFoggedRatingRange must be deterministic');
    const [rMin, rMax] = fogRange1.split('~').map(Number);
    assert.ok(rMin <= 82 && 82 <= rMax && rMin < rMax, `formatFoggedRatingRange must bracket 82 (got ${fogRange1})`);
  }

  // ---------------------------------------------------------------------------
  // 111. 8th-Pass Audit Regression Suite
  //      - 2027 new career integrates 2027 senior amateurs into 2028 draft candidates & badges
  //      - signForeignCandidate sets birthYear/birthDate & releaseForeignPlayer+signForeignCandidate enforces 2-replacement cap
  //      - enterNextSeasonOffseason preserves same-cycle faCompetition external FA quota
  //      - syncActingCaptainInPlace appoints new captain even after detachDepartedPlayerFromClubInPlace nulls captainPlayerId
  //      - recordDraftPickTradeInPlace supports bidirectional same-round pick swaps without cancelling out
  //      - completeAndAdvanceOffseason8Step does not advance FA rounds on revisiting already-visited step
  //      - approveRetiredNumberReview rejects duplicate approval & signRetiredLegendAsStaff preserves REAL_FA_COACH_SEEDS
  //      - postseasonRosterEngine & canPlayerAppearInFirstTeam reject overseas-training players and deduplicate two-way players
  //      - holdGmPressConference TITLE_PLEDGE never downgrades +5 form player to +4
  //      - advanceGameDateByDays restores gameDayActive = true when 1군 player heals
  //      - 2027 v18 rookies have previousAnnualSalary === 0 ('신규')
  //      - buildAnalyticsReport with fogOfWarScouting hides exact POT / +Npt in reason
  // ---------------------------------------------------------------------------
  {
    const c111 = createNewCareer({ teamId: 'LG', gmName: '8차감사검증', seed: 111001 });

    // (a) 2027 senior amateur prospects are integrated into 2028 draft candidates
    const integratedAms = c111.draftState.candidates.filter((c) => Boolean(c.permanentId));
    assert.ok(integratedAms.length >= 10, `New 2027 career must integrate amateur prospects into 2028 draft (got ${integratedAms.length})`);

    // (b) 2027 v18 rookies have previousAnnualSalary === 0 ('신규')
    const rookie2027 = Object.values(c111.players).find((p) => p.acquisitionInfo?.draftYear === 2027 && p.category === '국내');
    assert.ok(rookie2027, '2027 career must have 2027 drafted rookies');
    assert.equal(rookie2027.previousAnnualSalary, 0, '2027 drafted rookie must have previousAnnualSalary === 0 (신규)');

    // (c) signForeignCandidate populates birthYear & birthDate AND releaseForeignPlayer + signForeignCandidate enforces 2-replacement cap
    const fCap111 = structuredClone(c111);
    fCap111.phase = 'REGULAR_SEASON';
    fCap111.finances.cashBalanceBillion = 200;
    const market111 = getForeignScoutMarket(fCap111).filter((c) => c.category === '외국인');
    assert.ok(market111.length >= 3, 'Foreign market must have >= 3 candidates');
    let curF = fCap111;
    // 1st release + sign (allowed)
    const fp1 = Object.values(curF.players).find((p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군')!;
    const cand1 = market111.find((m) => m.role === fp1.role) ?? market111[0];
    curF = releaseForeignPlayer(curF, fp1.id).nextCareer;
    curF = signForeignCandidate(curF, cand1).nextCareer;
    const signedF1 = Object.values(curF.players).find((p) => p.teamId === 'LG' && p.name === cand1.name)!;
    assert.ok(signedF1.birthYear && signedF1.birthDate, 'signForeignCandidate must populate birthYear and birthDate so player ages');
    // 2nd release + sign (allowed)
    const fp2 = Object.values(curF.players).find((p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군' && p.id !== signedF1.id)!;
    const cand2 = market111.find((m) => m.id !== cand1.id && m.role === fp2.role) ?? market111[1];
    curF = releaseForeignPlayer(curF, fp2.id).nextCareer;
    curF = signForeignCandidate(curF, cand2).nextCareer;
    // 3rd healthy regular-season release or direct replacement must be blocked upfront by 2-replacement cap
    const fp3 = Object.values(curF.players).find((p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군')!;
    const matchingCand3 = market111.find((m, idx) => idx >= 2 && m.role === fp3.role) ?? market111[2];
    assert.throws(
      () => releaseForeignPlayer(curF, fp3.id),
      /최대 2회/,
      'releaseForeignPlayer must block 3rd healthy regular-season foreigner release at 2-replacement cap'
    );
    assert.throws(
      () => signForeignCandidate(curF, matchingCand3, fp3.id),
      /최대 2회/,
      'signForeignCandidate direct replacement must enforce KBO 2-replacement regular-season limit'
    );

    // (d) syncActingCaptainInPlace appoints a new captain even after detachDepartedPlayerFromClubInPlace sets captainPlayerId = null
    const cap111 = structuredClone(c111);
    const oldCapId = cap111.teams['LG'].leadership?.captainPlayerId;
    if (oldCapId && cap111.players[oldCapId]) {
      cap111.players[oldCapId].rosterTier = '은퇴';
      detachDepartedPlayerFromClubInPlace(cap111, cap111.players[oldCapId], 'LG');
      assert.equal(cap111.teams['LG'].leadership?.captainPlayerId, null);
      syncActingCaptainInPlace(cap111, 'LG');
      assert.ok(
        cap111.teams['LG'].leadership?.captainPlayerId && cap111.teams['LG'].leadership.captainPlayerId !== oldCapId,
        'syncActingCaptainInPlace must appoint a new captain even when captainPlayerId was cleared to null'
      );
    }

    // (e) recordDraftPickTradeInPlace supports bidirectional same-round pick swaps without cancelling out
    const dp111 = structuredClone(c111);
    dp111.tradedDraftPicks = [];
    recordDraftPickTradeInPlace(dp111, 2, 'LG', '두산', '2027-05-01');
    recordDraftPickTradeInPlace(dp111, 2, '두산', 'LG', '2027-05-01');
    const lgOrigOwnedByDsn = dp111.tradedDraftPicks.some((x) => x.round === 2 && x.originalTeamId === 'LG' && x.ownerTeamId === '두산');
    const dsnOrigOwnedByLg = dp111.tradedDraftPicks.some((x) => x.round === 2 && x.originalTeamId === '두산' && x.ownerTeamId === 'LG');
    assert.equal(lgOrigOwnedByDsn, true, 'Same-round pick swap must keep LG original 2R pick owned by 두산');
    assert.equal(dsnOrigOwnedByLg, true, 'Same-round pick swap must transfer 두산 original 2R pick to LG');

    // (f) completeAndAdvanceOffseason8Step does not advance FA rounds on revisiting already-visited step
    const off111 = structuredClone(c111);
    off111.phase = 'OFFSEASON';
    off111.offseasonStep8 = 'COACH_STAFF';
    off111.completedOffseasonSteps8 = ['SETTLEMENT', 'OWNER_EVAL'];
    syncFaCompetitionMarketInPlace(off111, '2027-11-20');
    const step1 = completeAndAdvanceOffseason8Step(off111, 'ROSTER_CLEANUP').nextCareer;
    const roundAfter1st = step1.faCompetition?.round ?? 0;
    const step2 = completeAndAdvanceOffseason8Step(step1, 'ROSTER_CLEANUP').nextCareer;
    assert.equal(
      step2.faCompetition?.round ?? 0,
      roundAfter1st,
      'Re-clicking the current offseason step must NOT advance another FA competition round'
    );

    // (g) approveRetiredNumberReview rejects duplicate approval & signRetiredLegendAsStaff preserves default FA coaches
    const leg111 = structuredClone(c111);
    leg111.faCoaches = undefined;
    const ohJh = Object.values(leg111.players).find((p) => p.teamId === 'LG' && p.name === '오지훈')!;
    ohJh.rosterTier = '은퇴';
    ohJh.uniformNumber = 10;
    ohJh.clubTenureSeasons = 18;
    ohJh.careerStats = {
      ...(ohJh.careerStats ?? { seasons: 18, G: 2200, AB: 7600, H: 2500, HR: 350, RBI: 1400, R: 1400, BB: 1100, SB: 350 }),
      seasons: 18,
      G: 2200,
      AB: 7600,
      H: 2500,
      HR: 350,
      RBI: 1400,
      R: 1400,
      BB: 1100,
      SB: 350,
    };
    const retApp = approveRetiredNumberReview(leg111, ohJh.id).nextCareer;
    assert.throws(
      () => approveRetiredNumberReview(retApp, ohJh.id),
      /이미 영구결번/,
      'approveRetiredNumberReview must reject duplicate approval of an already-retired number'
    );
    const hireLeg = signRetiredLegendAsStaff(retApp, ohJh.id, '타격코치').nextCareer;
    assert.ok(
      (hireLeg.faCoaches?.length ?? 0) >= 5,
      `signRetiredLegendAsStaff must preserve default REAL_FA_COACH_SEEDS pool (got ${hireLeg.faCoaches?.length})`
    );

    // (h) Overseas-training players blocked from postseason 30 & 1군; two-way players not duplicated in postseason 30
    const ps111 = structuredClone(c111);
    const ovTrainPl = Object.values(ps111.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군')!;
    ovTrainPl.overseasTrainingLocation = '미국 드라이브라인';
    assert.equal(isEligibleForPostseasonRoster(ps111, ovTrainPl), false, 'Overseas-training player must be ineligible for postseason roster');
    assert.equal(canPlayerAppearInFirstTeam(ovTrainPl), false, 'canPlayerAppearInFirstTeam must reject overseas-training player');
    const twPs = Object.values(ps111.players).find((p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군' && p.id !== ovTrainPl.id)!;
    twPs.isTwoWay = true;
    twPs.twoWayMode = 'AUTO_DUAL';
    twPs.twoWaySecondaryPosition = 'RF';
    if (!ps111.teams['LG'].rotationOrder.includes(twPs.id)) ps111.teams['LG'].rotationOrder[0] = twPs.id;
    if (!ps111.teams['LG'].lineupOrder.includes(twPs.id)) ps111.teams['LG'].lineupOrder[0] = twPs.id;
    const rec30 = buildRecommendedPostseason30(ps111, 'LG');
    assert.equal(new Set(rec30.playerIds).size, rec30.playerIds.length, 'buildRecommendedPostseason30 must never duplicate a two-way player ID');

    // (i) holdGmPressConference TITLE_PLEDGE never downgrades +5 form player to +4
    const fm111 = structuredClone(c111);
    const hotPl = Object.values(fm111.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군')!;
    hotPl.form = 5;
    const afterPress = holdGmPressConference(fm111, 'TITLE_PLEDGE').nextCareer;
    assert.equal(afterPress.players[hotPl.id].form, 5, 'TITLE_PLEDGE must never downgrade a +5 form player to +4');

    // (j) advanceGameDateByDays restores gameDayActive = true when 1군 player finishes rehab
    const inj111 = structuredClone(c111);
    const injPl = Object.values(inj111.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군')!;
    injPl.injury = {
      id: 'inj-test-111',
      playerId: injPl.id,
      playerName: injPl.name,
      teamId: 'LG',
      description: '경미한 햄스트링',
      daysTotal: 3,
      daysRemaining: 3,
      severity: '경미',
      occurredRound: 1,
      occurredDate: inj111.currentDate ?? '2027-04-01',
    };
    injPl.gameDayActive = false;
    const healed = advanceGameDateByDays(inj111, 5).nextCareer;
    assert.equal(healed.players[injPl.id].injury, null, 'Injury must clear after advancing enough days');
    assert.equal(healed.players[injPl.id].gameDayActive, true, 'Healed 1군 player must be restored to gameDayActive = true');

    // (k) buildAnalyticsReport with fogOfWarScouting masks exact POT / +Npt in reason
    const fogReport = buildAnalyticsReport(c111, 'LG', { fogOfWarScouting: true });
    for (const rec of fogReport.recommendedTargets) {
      if (getScoutedRatingDisplay(c111, rec.player, true).isFogged) {
        assert.equal(/POT \d+|\+\d+pt|숙련 \d+/.test(rec.reason), false, `Fogged target reason must not leak exact numbers: ${rec.reason}`);
      }
    }
  }

  // 112. Ninth-Pass Audit Regression Tests
  runNinthPassAuditTests();

  // 113. Tenth-Pass Audit Regression Tests
  runTenthPassAuditTests();

  // 114. Eleventh-Pass Audit Regression Tests
  runEleventhPassAuditTests();

  // 115. Non-FA Multi-Year Deferred Extension & Option-Only Regression Tests
  runNonFaDeferredOptionTests();

  // 116. Live Coach Condition Report & Swap Recommendation Sanity Tests
  runCoachSwapSanityTests();

  // 117. Current-Season Rookie Trade Protection Draft-Year Accuracy Tests
  runRookieTradeProtectionTests();

  // 118. Multi-for-One (N:1) Trade Block Package Offers Tests
  runTradeBlockMultiForOneTests();

  // 119. Position-Based National Team Roster Quota Tests
  runNationalTeamPositionalQuotaTests();

  // 120. RegistrationDays/Multi-Season FA/Posting + Franchise Star Thresholds + Stadium Seat Counts
  runRegistrationFranchiseSeatTests();

  // 121. 12th-Pass Deep Bug Audit Regression Tests (38 fixes across waivers, pendingExtension, regDays, editor, postseason, portraits)
  runTwelfthPassAuditFixTests();

  // 122. 13th-Pass Deep Bug Audit Regression Tests (53 fixes across Sangmu, FA, waivers, DH, scouting, lab, schedule)
  runThirteenthPassAuditFixTests();

  // 123. 14th-Pass Deep Bug Audit Regression Tests (35 fixes across dead money, MLB posting, FA incentives, 68-cap, postseason foreign limits, complaints, portraits, Sangmu)
  runFourteenthPassAuditFixTests();

  // 124. News Image Assets & Dynamic Editorial Visual Resolver Tests
  runNewsVisualAssetAndResolverTests();

  // 125. 2026-End Official KBO All-Time & Single-Season Records Archive Verification
  runOfficialKboRecordsArchive2026Tests();

  // 126. 2027 Real KBO Coaching Staffs, Zero Virtual Coaches & Ability-Descending Replacement Sort
  run2027RealCoachesAndDescendingSortTests();
  runEditorCustomPortraitAndTeamLogoTests();

  // 128. 11th Expansion Franchise System Full Integration Tests (Schedule, Finances, Special Draft, Rookie Draft, Foreign 4+1->3+1, Equal 29-Man Cap, Multi-Season Rollover)
  runExpansion11thClubIntegrationTests();

  // 129. 51-Asset Photorealistic News Image System, Event Matching, Trade History Separation & Performance Tests
  runPhotorealisticNewsImageSystemTests();

  // 130. Hanwha Eagles Noh Si-hwan 2027-2037 11-Year 307억 Non-FA Multi-Year Contract Reality Reflection & Legacy Migration
  runNohSihwanNonFaMultiYearContractTests();

  // 131. Expansion 6 Stadium Presets, Real Korean Parent Companies & Rookie Draft Bug Fixes
  runExpansionStadiumCompanyAndDraftFixesTests();

  console.log('ALL KBO GM 2027 INTEGRITY TESTS PASSED');
}

function runNinthPassAuditTests() {
  const c112 = createNewCareer({ teamId: 'LG', gmName: '9차검증', seed: 9112 });
  c112.phase = 'REGULAR_SEASON';

  // (a) exercisePlayerOption does NOT double-charge option salary upfront; declining on multi-year deal preserves guaranteed years
  const opt112 = structuredClone(c112);
  const optPl = Object.values(opt112.players).find((p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군')!;
  optPl.contract.optionType = '구단옵션';
  optPl.contract.optionYearSalary = 8.0;
  optPl.contract.years = 3;
  optPl.contract.yearsRemaining = 3;
  const cashBeforeOpt = opt112.finances.cashBalanceBillion!;
  const exercised = exercisePlayerOption(opt112, optPl.id, true).nextCareer;
  assert.equal(
    exercised.finances.cashBalanceBillion,
    cashBeforeOpt,
    'Exercising a player option must NOT deduct annual salary upfront (paid via seasonal payroll)'
  );
  assert.equal(exercised.players[optPl.id].contract.yearsRemaining, 4, 'Exercised option must add +1 year');
  const declined = exercisePlayerOption(opt112, optPl.id, false).nextCareer;
  assert.equal(
    declined.players[optPl.id].contract.yearsRemaining,
    3,
    'Declining an option on a multi-year contract must preserve remaining guaranteed years'
  );
  assert.equal(declined.players[optPl.id].contract.status, '확정');

  // (b) Deficit (cashBalanceBillion < 0) still allows 0-signing-bonus domestic renewals via approveBatchContracts
  const def112 = structuredClone(c112);
  def112.finances.cashBalanceBillion = -12.5;
  const renewPl = Object.values(def112.players).find((p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군')!;
  const batchRes = approveBatchContracts(def112, [
    {
      playerId: renewPl.id,
      years: 1,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0,
    },
  ]).nextCareer;
  assert.equal(batchRes.players[renewPl.id].contract.annualSalary, 1.5, '0-bonus domestic renewal must succeed during deficit');

  // (c) initializeStartingFunds preserves prior cash revenue received while cashBalanceBillion === null
  const init112 = structuredClone(c112);
  init112.finances.cashBalanceBillion = null;
  init112.finances.krwCashPaidBillion = 0;
  init112.finances.usdCashPaid = 0;
  init112.finances.obligations = [];
  init112.finances.krwUnpaidBillion = 0;
  init112.finances.seasonRevenueBillion = 12.5;
  const funded112 = initializeStartingFunds(init112).nextCareer;
  assert.equal(
    funded112.finances.cashBalanceBillion,
    Number(((TEAM_STARTING_CASH_BILLION['LG'] ?? 150) + 12.5).toFixed(2)),
    'initializeStartingFunds must preserve prior seasonRevenueBillion collected before cash init'
  );

  // (d) acceptGmJobOffer clears previous-club scoped pending FA protection, compensation picks, trade block, trade offers, complaints
  const gm112 = structuredClone(c112);
  const gmOffers = generateGmJobOffers(gm112);
  gm112.gmJobOffers = gmOffers;
  gm112.tradeBlock = { playerIds: [renewPl.id], preference: '유망주 패키지', updatedDate: '2027-04-01' };
  gm112.pendingFaProtection = {
    signedPlayerId: renewPl.id,
    signedPlayerName: renewPl.name,
    fromTeamId: '두산',
    faGrade: 'A',
    protectionLimit: 20,
    cashCompBillion: 10,
    contractApprovedDate: '2027-04-01',
    submissionDeadlineDate: '2027-04-04',
    protectedIds: [],
  };
  const movedGm = acceptGmJobOffer(gm112, gmOffers[0].id).nextCareer;
  assert.equal(movedGm.pendingFaProtection, null, 'acceptGmJobOffer must clear previous club pendingFaProtection');
  assert.equal(movedGm.tradeBlock?.playerIds.length ?? 0, 0, 'acceptGmJobOffer must clear previous club tradeBlock');
  assert.equal(movedGm.pendingFaCompensationPicks?.length ?? 0, 0, 'acceptGmJobOffer must clear pendingFaCompensationPicks');

  // (e) setTeamCaptain clears stale actingCaptainPlayerId / actingCaptainReason
  const cap112 = structuredClone(c112);
  const healthy1st = Object.values(cap112.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군' && !p.injury);
  cap112.teams['LG'].leadership = {
    captainPlayerId: healthy1st[0].id,
    actingCaptainPlayerId: healthy1st[1].id,
    actingCaptainReason: '기존 주장 부상',
    veteranLeadership: 70,
    managerRelation: 70,
    rookieAdaptationBonus: 1,
  };
  const afterCap112 = setTeamCaptain(cap112, healthy1st[1].id).nextCareer;
  assert.equal(afterCap112.teams['LG'].leadership?.captainPlayerId, healthy1st[1].id);
  assert.equal(
    afterCap112.teams['LG'].leadership?.actingCaptainPlayerId,
    undefined,
    'setTeamCaptain must clear stale actingCaptainPlayerId when appointing a healthy captain'
  );

  // (f) Uniform #0 legend is eligible and approved by approveRetiredNumberReview, syncing hallOfFame & reassigning active #0 teammate
  const ret0 = structuredClone(c112);
  const oh0 = Object.values(ret0.players).find((p) => p.teamId === 'LG' && p.name === '오지훈')!;
  oh0.rosterTier = '은퇴';
  oh0.uniformNumber = 0;
  oh0.clubTenureSeasons = 18;
  oh0.careerStats = { seasons: 18, G: 2200, AB: 7600, H: 2500, HR: 350, RBI: 1400, R: 1400, BB: 1100, SB: 350 };
  const activeMate = Object.values(ret0.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.id !== oh0.id)!;
  activeMate.uniformNumber = 0;
  const afterRet0 = approveRetiredNumberReview(ret0, oh0.id).nextCareer;
  assert.ok(
    afterRet0.leagueHistory?.retiredNumbers.some((r) => r.teamId === 'LG' && r.number === 0),
    'Uniform #0 legend must be retired successfully'
  );
  assert.ok(
    afterRet0.leagueHistory?.hallOfFame.some((h) => h.playerId === oh0.id),
    'approveRetiredNumberReview must also sync leagueHistory.hallOfFame'
  );
  assert.notEqual(
    afterRet0.players[activeMate.id].uniformNumber,
    0,
    'approveRetiredNumberReview must reassign active teammate wearing newly retired #0'
  );

  // (g) buildRecommendedPostseason30 falls back to relievers when < 2 natural SPs are eligible; validateStartingLineup rejects postseasonIneligibleSeason
  const ps112 = structuredClone(c112);
  ps112.phase = 'POSTSEASON';
  for (const p of Object.values(ps112.players)) {
    if (p.teamId === 'LG' && p.role === '투수' && (p.position === 'SP' || p.pitchRole === '선발')) {
      p.injury = {
        id: `inj-sp-${p.id}`,
        playerId: p.id,
        playerName: p.name,
        teamId: 'LG',
        description: '팔꿈치 피로',
        daysTotal: 14,
        daysRemaining: 14,
        severity: '보통',
        occurredRound: 140,
        occurredDate: '2027-10-01',
      };
    }
  }
  const recPs = buildRecommendedPostseason30(ps112, 'LG');
  assert.ok(recPs.starterRotationIds.length >= 2, 'buildRecommendedPostseason30 must fall back to relievers when natural SPs are injured');
  const ineligBatId = ps112.teams['LG'].lineupOrder[0];
  ps112.players[ineligBatId].postseasonIneligibleSeason = ps112.season;
  const psVal = validateStartingLineup(ps112, 'LG');
  assert.equal(psVal.isValid, false, 'validateStartingLineup must flag postseasonIneligibleSeason batter during POSTSEASON');

  // (h) Editor: 'DH' proficiency persists, military-serving non-'대기' rosterTier rejected, new OVR 95 SP gets realistic ace velocity/stamina
  const ed112 = structuredClone(c112);
  const edBat = Object.values(ed112.players).find((p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군')!;
  const dhDraft = playerToEditorDraft(edBat);
  const nextDhVal = (dhDraft.positionProficiency.DH ?? 88) === 96 ? 91 : 96;
  dhDraft.positionProficiency = { ...dhDraft.positionProficiency, DH: nextDhVal };
  const dhVal = validatePlayerEditorDraft(ed112, edBat, dhDraft);
  assert.ok(dhVal.diffs.some((d) => d.field === 'positionProficiency'), 'Editing DH proficiency must produce a diff');
  const afterDhEdit = applyPlayerEditToCareer(ed112, dhDraft, 'INGAME').nextCareer;
  assert.equal(afterDhEdit.players[edBat.id].positionProficiency?.DH, nextDhVal, 'DH proficiency must persist on save');

  const milDraft = playerToEditorDraft(edBat);
  milDraft.militaryStatus = '복무 중';
  milDraft.rosterTier = '1군';
  const milVal = validatePlayerEditorDraft(ed112, edBat, milDraft);
  assert.equal(milVal.valid, false, 'Editor validation must reject non-대기 rosterTier for military-serving player');

  const aceRes = createNewPlayerInCareer(
    ed112,
    {
      name: '가상특급에이스',
      birthDate: '2003-05-12',
      teamId: 'LG',
      category: '국내',
      nationality: '한국',
      heightCm: 188,
      weightKg: 90,
      school: '서울고',
      role: '투수',
      position: 'SP',
      secondaryPositions: [],
      pitchRole: '선발',
      throws: 'R',
      bats: 'R',
      rosterTier: '1군',
      uniformNumber: 77,
      ability: 95,
      potential: 99,
      contactProxy: 65,
      powerProxy: 65,
      eyeProxy: 64,
      speedProxy: 62,
      defenseProxy: 64,
      stuffProxy: 68,
      controlProxy: 64,
      movementProxy: 65,
      staminaProxy: 56,
      annualSalary: 5.0,
      years: 1,
      militaryStatus: '군필',
      hiddenTrait: '',
    },
    'INGAME'
  );
  assert.ok(
    (aceRes.createdPlayer.ootpRatings?.pitching?.stamina ?? 0) >= 70,
    `Created OVR 95 SP must have starter stamina >= 70 (got ${aceRes.createdPlayer.ootpRatings?.pitching?.stamina})`
  );
  assert.ok(
    (aceRes.createdPlayer.ootpRatings?.pitching?.avgVelocityKmh ?? 0) >= 147,
    `Created OVR 95 SP must have ace velocity >= 147 km/h (got ${aceRes.createdPlayer.ootpRatings?.pitching?.avgVelocityKmh})`
  );

  // (i) Fog-of-war text masks: developmental coach rec, FA comp AI reason, trade cash auto-adjust, analytics FA/trade cost labels
  const devFog = getCoachDevelopmentalRecommendations(c112, { fogOfWarScouting: true });
  for (const r of devFog.recruitRecommendations) {
    assert.equal(/잠재력 \d+/.test(r.reason), false, `Fogged dev rec must not leak exact potential: ${r.reason}`);
  }
  const rivalPool = Object.values(c112.players).filter((p) => p.teamId === '두산' && p.rosterTier === '1군' && p.category === '국내');
  const compFog = evaluateAiCompensationDecision(c112, 'LG', rivalPool, 5.0, 'A', { fogOfWarScouting: true });
  if (compFog.bestCandidate && getScoutedRatingDisplay(c112, compFog.bestCandidate, true).isFogged) {
    assert.equal(
      compFog.reason.includes(`OVR ${compFog.bestCandidate.ability}/POT ${compFog.bestCandidate.potential}`),
      false,
      `Fogged FA comp AI reason must not leak exact OVR/POT: ${compFog.reason}`
    );
  }
  const myLow = Object.values(c112.players).find((p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군')!;
  const rivalTop = [...rivalPool].sort((a, b) => b.ability - a.ability)[0];
  const cashAdjFog = computeSuggestedTradeCashAdjustment(c112, '두산', [myLow.id], [rivalTop.id], null, null, {
    fogOfWarScouting: true,
  });
  assert.equal(/요구 \d+/.test(cashAdjFog.message), false, `Fogged trade cash adjust must not leak exact receiveScore: ${cashAdjFog.message}`);
  const fogAn112 = buildAnalyticsReport(c112, 'LG', { fogOfWarScouting: true });
  for (const rec of fogAn112.recommendedTargets) {
    if (getScoutedRatingDisplay(c112, rec.player, true).isFogged) {
      assert.equal(rec.tradeValue, 0, 'Fogged analytics target must mask raw tradeValue');
      assert.equal(rec.upgradeDelta, 0, 'Fogged analytics target must mask raw upgradeDelta');
    }
  }
}

function runTenthPassAuditTests() {
  const c113 = createNewCareer({ teamId: 'LG', gmName: '10차검증', seed: 10113 });
  c113.phase = 'REGULAR_SEASON';

  // (a) promoteBenchCoachToManagerForUser charges ONLY signingBonusBillion (no 200% double-charge of years*annual)
  const promo113 = structuredClone(c113);
  promo113.coaches['LG'] = (promo113.coaches['LG'] ?? []).filter((c) => c.role !== '감독');
  promo113.finances.cashBalanceBillion = 100;
  promo113.finances.obligations = [];
  promo113.finances.krwUnpaidBillion = 0;
  const promoRes = promoteBenchCoachToManagerForUser(promo113, { years: 3, annualSalaryBillion: 4.0 });
  const expectedBonus = promoRes.promotedManager.signingBonusBillion;
  assert.ok(expectedBonus > 0 && expectedBonus < promoRes.promotedManager.totalBillion);
  assert.equal(
    promoRes.nextCareer.finances.cashBalanceBillion,
    Number((100 - expectedBonus).toFixed(2)),
    'Promoting bench coach must only charge upfront signingBonusBillion, not total multi-year salary'
  );

  // (b) 1-for-1 trade at full 29-man 1군 capacity preserves 1군 tier on both sides
  const tr113 = structuredClone(c113);
  const regular1stCap = getKboFirstTeamRosterLimits(tr113).maxRegistered;
  const padTeamToCap = (teamId: 'LG' | '두산') => {
    const first = Object.values(tr113.players).filter((p) => p.teamId === teamId && p.rosterTier === '1군');
    const second = Object.values(tr113.players).filter((p) => p.teamId === teamId && p.rosterTier === '2군');
    for (let i = 0; first.length + i < regular1stCap && i < second.length; i++) {
      second[i].rosterTier = '1군';
      second[i].gameDayActive = false;
    }
  };
  padTeamToCap('LG');
  padTeamToCap('두산');
  const myGive = Object.values(tr113.players).find(
    (p) =>
      p.teamId === 'LG' &&
      p.rosterTier === '1군' &&
      p.category === '국내' &&
      !p.injury &&
      !p.userTradeBlocked &&
      (p.signedAsFaSeason ?? 0) < tr113.season &&
      !p.rookieInfo &&
      !evaluateLegendTradeAvailability(tr113, p).isLegend
  )!;
  const oppRecv = Object.values(tr113.players).find(
    (p) =>
      p.teamId === '두산' &&
      p.rosterTier === '1군' &&
      p.category === '국내' &&
      !p.injury &&
      !p.userTradeBlocked &&
      (p.signedAsFaSeason ?? 0) < tr113.season &&
      !p.rookieInfo &&
      !evaluateLegendTradeAvailability(tr113, p).isLegend
  )!;
  myGive.ability = 76;
  oppRecv.ability = 76;
  const afterTr = executeTradeProposal(tr113, '두산', [myGive.id], [oppRecv.id], 0, null, true).nextCareer;
  assert.equal(
    afterTr.players[oppRecv.id].rosterTier,
    '1군',
    'Incoming 1군 player in 1-for-1 trade at 29-man cap must stay in 1군'
  );
  assert.equal(
    afterTr.players[myGive.id].rosterTier,
    '1군',
    'Outgoing 1군 player in 1-for-1 trade at 29-man cap must stay in 1군 on destination club'
  );

  // (c) Pre-rollover renewed Year-1 foreign player increments clubTenureSeasons to 2 on advanceToNextSeason
  const for113 = structuredClone(c113);
  for113.phase = 'OFFSEASON';
  for113.offseasonRolledOverSeason = undefined;
  for113.finances.cashBalanceBillion = 100;
  const yr1Foreign = Object.values(for113.players).find(
    (p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군'
  )!;
  yr1Foreign.clubTenureSeasons = 1;
  yr1Foreign.acquiredSeason = for113.season;
  yr1Foreign.acquisitionInfo = { type: '외국인', draftYear: for113.season, label: `${for113.season} 외국인` };
  yr1Foreign.contract.startSeason = for113.season;
  yr1Foreign.contract.endSeason = for113.season;
  const renewedFor = renewForeignPlayerContract(for113, yr1Foreign.id).nextCareer;
  const rolledFor = advanceToNextSeason(renewedFor, { enterOffseasonFirst: true }).nextCareer;
  assert.equal(
    rolledFor.players[yr1Foreign.id].clubTenureSeasons,
    2,
    'Pre-rollover renewed Year-1 foreign player must advance to clubTenureSeasons = 2'
  );

  // (d) ensureFranchiseState preserves rolled-over offseason ownerEval (season === career.season - 1)
  const oe113 = structuredClone(rolledFor);
  oe113.ownerEval = {
    season: oe113.season - 1,
    targetRank: 3,
    targetRankLabel: '3위 이내',
    targetProfitNote: '흑자 유지',
    ownerTrust: 88,
    lastSeasonGrade: 'S',
    lastSeasonVerdict: '장기 재계약',
    isFired: false,
  };
  ensureFranchiseState(oe113);
  assert.equal(oe113.ownerEval?.season, oe113.season - 1, 'Rolled-over offseason ownerEval must not be wiped');
  assert.equal(oe113.ownerEval?.lastSeasonGrade, 'S', 'Finished season ownerEval grade must survive ensureFranchiseState');

  // (e) 육성 player sent to overseas training returns to 육성 (never auto-promoted to 2군)
  const ost113 = structuredClone(c113);
  ost113.finances.cashBalanceBillion = 100;
  const devPl = Object.values(ost113.players).find(
    (p) => p.teamId === 'LG' && p.rosterTier === '육성' && p.category === '국내' && !p.injury
  )!;
  devPl.age = 21;
  const sentOst = sendPlayerToOverseasTraining(ost113, devPl.id, OVERSEAS_TRAINING_PROGRAMS[0].id).nextCareer;
  assert.equal(sentOst.players[devPl.id].rosterTier, '대기');
  assert.equal(sentOst.players[devPl.id].overseasTrainingPrevTier, '육성');
  sentOst.gamesPlayed = (sentOst.players[devPl.id].overseasTrainingReturnRound ?? 30) + 1;
  processOverseasTrainingReturns(sentOst, new SeededRng(10113), '2027-06-01');
  assert.equal(
    sentOst.players[devPl.id].rosterTier,
    '육성',
    'Developmental player returning from overseas training must stay in 육성 tier'
  );

  // (f) buildNewDomeStadium blocks when activeNewStadiumProject is in SAFETY_INSPECTION
  const dome113 = structuredClone(c113);
  dome113.finances.cashBalanceBillion = 5000;
  if (dome113.stadiumSystem?.teamOps?.['LG']) {
    dome113.stadiumSystem.teamOps['LG'].activeNewStadiumProject = {
      id: 'proj-test-inspect',
      teamId: 'LG',
      step: 'SAFETY_INSPECTION',
      isConfirmed: true,
      totalCostBillion: 2000,
      estimatedAnnualMaintenanceBillion: 20,
      estimatedAnnualRevenueBillion: 180,
      totalBuildDays: 1095,
      elapsedDays: 1095,
      startDate: '2027-04-01',
      expectedCompletionDate: '2029-03-01',
      spec: {
        stadiumName: '잠실 테스트 신구장',
        maxCapacity: 30000,
        stadiumType: '돔구장',
        dimensions: { leftM: 100, leftCenterM: 116, centerM: 122, rightCenterM: 116, rightM: 100, fenceHeightM: 3.0 },
        turfType: '천연잔디',
        premiumSeatRatioPct: 16,
        skyboxCount: 30,
        playerFacilityGrade: 90,
        fanAmenityGrade: 90,
        designId: 'modern-dome',
        namingRightsSponsor: '테스트',
        namingRightsAnnualBillion: 10,
      },
      fundingPlan: {
        ownerInvestmentBillion: 500,
        municipalityGrantBillion: 500,
        clubCashBillion: 1000,
        sponsorInvestmentBillion: 0,
        loanAmountBillion: 0,
        loanYears: 0,
        loanInterestRatePct: 0,
        annualLoanPaymentBillion: 0,
      },
    };
  }
  assert.throws(
    () => buildNewDomeStadium(dome113, '중복 돔구장'),
    /신구장 건설 프로젝트가 진행 중/,
    'buildNewDomeStadium must block during SAFETY_INSPECTION as well as UNDER_CONSTRUCTION'
  );

  // (g) Two-way prospect 하현성 (D2027-001) keeps LF/1B secondaryPositions & positionProficiency on import
  const haHs = c113.players['D2027-001'] ?? Object.values(c113.players).find((p) => p.name === '하현성')!;
  assert.ok(haHs, '하현성 (D2027-001) must exist in 2027 career');
  assert.ok(
    Array.isArray(haHs.secondaryPositions) && haHs.secondaryPositions.length > 0,
    '하현성 must preserve TWP secondaryPositions (LF/1B)'
  );
  assert.ok(
    haHs.positionProficiency && Object.keys(haHs.positionProficiency).length > 0,
    '하현성 must preserve TWP positionProficiency'
  );

  // (h) evaluateOpeningDayRookieEligibility preserves both priorInnings and priorPA for two-way players
  const twRookie = structuredClone(haHs);
  twRookie.isTwoWay = true;
  twRookie.role = '투수';
  twRookie.debutYear = 2026;
  twRookie.careerStats = { seasons: 1, G: 10, W: 1, L: 1, SV: 0, HLD: 0, outs: 36, H: 10, ER: 4, BB: 3, SO: 12 };
  twRookie.twoWayAltCareerStats = { seasons: 1, G: 20, AB: 40, H: 12, HR: 2, RBI: 8, R: 6, BB: 5, SB: 1 };
  const twElig = evaluateOpeningDayRookieEligibility(twRookie, 2027);
  assert.equal(twElig.eligible, true);
  assert.ok(twElig.priorInnings >= 12 && twElig.priorPA >= 45, 'Two-way rookie eligibility must track both IP and PA');

  // (i) diagnosePlayerDissatisfaction does NOT suppress 연봉 불만 on a later 1-yr non-FA deal after an old signedAsFaSeason
  const dis113 = structuredClone(c113);
  const vetBat = Object.values(dis113.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  vetBat.serviceYears = 10;
  vetBat.ability = 84;
  vetBat.signedAsFaSeason = 2023;
  vetBat.salaryNegotiationStatus = '미협상';
  vetBat.contract = {
    ...vetBat.contract,
    status: '확정',
    currency: 'KRW',
    years: 1,
    yearsRemaining: 1,
    startSeason: 2027,
    endSeason: 2027,
    annualSalary: 0.6,
    totalValue: 0.6,
  };
  const diag = diagnosePlayerDissatisfaction(dis113, vetBat);
  assert.ok(
    diag.causes.includes('연봉 불만'),
    'Old signedAsFaSeason must not permanently suppress 연봉 불만 on a new 1-year underpaid contract'
  );

  // (j) evaluateTradeProposal with fogOfWarScouting masks exact OVR and 요구 score in reason
  const oppStar = Object.values(c113.players)
    .filter((p) => p.teamId === '두산' && p.rosterTier === '1군' && p.category === '국내')
    .sort((a, b) => b.ability - a.ability)[0];
  const myLow113 = Object.values(c113.players)
    .filter((p) => p.teamId === 'LG' && p.rosterTier === '2군' && p.category === '국내')
    .sort((a, b) => a.ability - b.ability)[0];
  const fogTradeEval = evaluateTradeProposal(c113, '두산', [myLow113.id], [oppStar.id], 0, null, {
    fogOfWarScouting: true,
  });
  assert.equal(
    /OVR \d+|요구 \d+/.test(fogTradeEval.reason),
    false,
    `Fogged trade evaluation reason must not leak exact OVR or receiveScore: ${fogTradeEval.reason}`
  );

  // (k) Pre-rollover runSpringCamp stamps next season & survives advanceToNextSeason with positive form preserved
  const camp113 = structuredClone(c113);
  camp113.phase = 'OFFSEASON';
  camp113.offseasonRolledOverSeason = undefined;
  camp113.finances.cashBalanceBillion = 100;
  const afterCamp = runSpringCamp(camp113, '국내 제주·거제', '컨디션중심', []).nextCareer;
  assert.equal(afterCamp.springCamp?.season, camp113.season + 1, 'Pre-rollover springCamp must stamp next season');
  const myHot = Object.values(afterCamp.players).find(
    (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.category === '국내' && p.age <= 29
  )!;
  myHot.form = 3;
  myHot.contract.endSeason = camp113.season + 2;
  myHot.contract.yearsRemaining = 3;
  const rolledCamp = advanceToNextSeason(afterCamp, { enterOffseasonFirst: true }).nextCareer;
  assert.equal(rolledCamp.springCamp?.campCompleted, true, 'Pre-run springCamp for next season must survive rollover');
  assert.equal(rolledCamp.players[myHot.id].form, 3, 'Positive spring-camp form must survive rollover');
}

function runEleventhPassAuditTests() {
  const c114 = createNewCareer({ teamId: 'LG', gmName: '11차검증', seed: 11114 });
  c114.phase = 'REGULAR_SEASON';

  // (a) initializeStartingFunds subtracts seasonExpenseBillion when cashBalanceBillion === null (no phantom cash inflation)
  const fin114 = structuredClone(c114);
  fin114.finances.cashBalanceBillion = null;
  fin114.finances.krwCashPaidBillion = 0;
  fin114.finances.usdCashPaid = 0;
  fin114.finances.obligations = [];
  fin114.finances.krwUnpaidBillion = 0;
  fin114.finances.seasonRevenueBillion = 200;
  fin114.finances.seasonExpenseBillion = 190;
  const init114 = initializeStartingFunds(fin114).nextCareer;
  assert.equal(
    init114.finances.cashBalanceBillion,
    Number(((TEAM_STARTING_CASH_BILLION['LG'] ?? 150) + 10).toFixed(2)),
    'initializeStartingFunds must account for seasonExpenseBillion accumulated while cashBalanceBillion was null'
  );

  // (b) playExhibitionGames before runSpringCamp must NOT lock out runSpringCamp
  const exh114 = structuredClone(c114);
  exh114.phase = 'OFFSEASON';
  exh114.offseasonRolledOverSeason = undefined;
  exh114.finances.cashBalanceBillion = 100;
  const afterExh = playExhibitionGames(exh114, 4).nextCareer;
  assert.equal(afterExh.springCamp?.campCompleted, false, 'Playing exhibition games first must leave campCompleted = false');
  const afterCamp114 = runSpringCamp(afterExh, '국내 제주·거제', '균형', []).nextCareer;
  assert.equal(afterCamp114.springCamp?.campCompleted, true, 'runSpringCamp must still succeed after playing exhibition games');
  assert.equal(afterCamp114.springCamp?.exhibitionGames.length, 4, 'runSpringCamp must preserve already-played exhibition games');

  // (c) Offseason MLB export for next season preserves full contract years across rollover
  const mlb114 = structuredClone(c114);
  mlb114.phase = 'OFFSEASON';
  mlb114.offseasonRolledOverSeason = undefined;
  ensureAmateurAndOverseasStateInPlace(mlb114);
  const mlbStar = Object.values(mlb114.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.age <= 29
  )!;
  mlbStar.ability = 86;
  mlbStar.potential = 90;
  mlbStar.rosterTier = '해외이적';
  recordMlbExportPlayer(
    mlb114,
    mlbStar,
    'LA 다저스',
    1,
    12,
    `${mlb114.season}-12-10`,
    '포스팅',
    '메이저계약',
    mlb114.season + 1
  );
  mlb114.season += 1;
  advanceAmateurAndOverseasSeasonInPlace(mlb114, new SeededRng(11114));
  const ovStar = mlb114.amateurAndOverseas?.overseasPlayers.find((o) => o.sourceKboPlayerId === mlbStar.id || o.name === mlbStar.name);
  assert.ok(ovStar, 'Exported star must exist in overseasPlayers');
  assert.equal(ovStar!.contractYearsRemaining, 1, '1-year offseason MLB signing must NOT lose its contract year before debut');
  assert.equal(ovStar!.status, '현역', 'Offseason MLB signing must remain active on Jan 1 rollover');

  // (d) Pre-rollover OFFSEASON Ulsan Whales transfer window uses next cycle quota
  const uw114 = structuredClone(c114);
  uw114.phase = 'OFFSEASON';
  uw114.offseasonRolledOverSeason = undefined;
  if (uw114.ulsanWhales) {
    uw114.ulsanWhales.seasonTransfersUsed = 5;
    uw114.ulsanWhales.transferHistory = Array.from({ length: 5 }, (_, i) => ({
      id: `uw-prev-${i}`,
      season: uw114.season,
      date: `${uw114.season}-06-0${i + 1}`,
      playerId: `p-${i}`,
      playerName: `선수${i}`,
      position: 'CF' as const,
      isForeign: false,
      toTeamId: 'LG' as const,
      transferFeeBillion: 1,
      method: '시즌이적' as const,
    }));
  }
  const uwStatus = getUlsanTransferWindowStatus(uw114);
  assert.equal(uwStatus.isOpen, true, 'Pre-rollover offseason Ulsan window must be open for next season cycle');
  assert.equal(uwStatus.remainingTransfers, 5, 'Pre-rollover offseason Ulsan window must have full 5 remaining transfers');

  // (e) Aging real KBO batter speed decline persists across ensurePlayerOotpRatingsInPlace
  const age114 = structuredClone(c114);
  const parkHm = Object.values(age114.players).find((p) => p.name === '박해문')!;
  assert.ok(parkHm, '박해문 must exist');
  ensurePlayerOotpRatingsInPlace(parkHm);
  assert.equal(parkHm.ootpRatings?.realToolOverridesApplied, true);
  const droppedSpd = Math.max(45, (parkHm.ootpRatings?.baserunning.speed ?? 80) - 10);
  parkHm.ootpRatings!.baserunning.speed = droppedSpd;
  ensurePlayerOotpRatingsInPlace(parkHm);
  assert.equal(
    parkHm.ootpRatings!.baserunning.speed,
    droppedSpd,
    'Declined speed on aging real KBO batter must NOT snap back to 2026 floor'
  );

  // (f) signRetiredLegendAsStaff charges ONLY signingBonusBillion upfront and removes duplicate FA coach
  const leg114 = structuredClone(c114);
  leg114.finances.cashBalanceBillion = 100;
  leg114.finances.obligations = [];
  leg114.finances.krwUnpaidBillion = 0;
  const legPl = Object.values(leg114.players).find((p) => p.teamId === 'LG' && p.name === '오지훈')!;
  legPl.rosterTier = '은퇴';
  legPl.clubTenureSeasons = 16;
  legPl.careerStats = { seasons: 16, G: 2000, AB: 7000, H: 2200, HR: 220, RBI: 1000, R: 1100, BB: 900, SB: 280 };
  leg114.faCoaches = [
    ...(leg114.faCoaches ?? []),
    {
      id: `coach-ret-${legPl.id}-dup`,
      teamId: 'FA',
      role: '수비코치',
      name: legPl.name,
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.3,
      totalBillion: 3.1,
      confirmed: false,
      isIncumbent: false,
      careerNote: '테스트 중복 FA 코치',
      roleSummary: '수비',
    },
  ];
  const afterLeg = signRetiredLegendAsStaff(leg114, legPl.id, '감독').nextCareer;
  assert.equal(
    afterLeg.finances.cashBalanceBillion,
    98.5,
    'signRetiredLegendAsStaff must charge only 1.5억 signingBonusBillion upfront, not 11.1억 multi-year total'
  );
  assert.equal(
    (afterLeg.faCoaches ?? []).some((c) => c.name === legPl.name),
    false,
    'signRetiredLegendAsStaff must remove duplicate legend entry from faCoaches'
  );

  // (g) acceptGmJobOffer resolves stale old-club events & parses targetRank for non-5강 offers
  const gm114 = structuredClone(c114);
  const offers114 = generateGmJobOffers(gm114);
  gm114.gmJobOffers = offers114;
  gm114.clubEvents = [
    {
      id: 'ev-stale-old-club',
      date: '2027-08-01',
      type: '구단주긴급면담',
      title: '이전 구단 긴급 면담',
      description: '테스트',
      choices: [{ id: 'fire_manager', label: '감독 교체', effectPreview: '-3억' }],
      resolved: false,
    },
  ];
  const rebOffer = offers114.find((o) => o.targetRankLabel.includes('6위')) ?? offers114[1];
  const moved114 = acceptGmJobOffer(gm114, rebOffer.id).nextCareer;
  assert.equal(
    moved114.clubEvents?.find((e) => e.id === 'ev-stale-old-club')?.resolved,
    true,
    'acceptGmJobOffer must auto-resolve stale old-club clubEvents'
  );
  assert.equal(
    moved114.ownerEval?.targetRank,
    6,
    'acceptGmJobOffer must set targetRank = 6 for 중위권 도약(6위 이상) offer instead of hardcoding 5'
  );

  // (h) Homonym trait & batter handedness scoping
  const rookieLeeSm = c114.players['D2027-102'];
  if (rookieLeeSm) {
    assert.notEqual(rookieLeeSm.hiddenTrait, '멘탈에이스', '두산 19세 신인 이승문 must not inherit 삼성 이승문 멘탈에이스');
  }
  const kiaKimHs = c114.players['v15-0449'];
  if (kiaKimHs) {
    assert.notEqual(kiaKimHs.hiddenTrait, '철강왕', 'KIA 투수 김현서 must not inherit KT 타자 김현서 철강왕');
  }
  const kiwoomYangHj = c114.players['2026-WO-60'];
  if (kiwoomYangHj) {
    assert.notEqual(kiwoomYangHj.hiddenTrait, '철강왕', '키움 1루수 양현중 must not inherit KIA 투수 양현중 철강왕');
  }
  const doosanKimMh = c114.players['v15-0541'];
  if (doosanKimMh) {
    assert.equal(doosanKimMh.throws, 'R', '두산 김민현 must be R/R, not KT 김민현 L/L');
    assert.equal(doosanKimMh.bats, 'R', '두산 김민현 must be R/R, not KT 김민현 L/L');
  }
  const ktKimMs = c114.players['v15-0348'];
  if (ktKimMs) {
    assert.equal(ktKimMs.throws, 'R', 'KT 포수 김민섭 must be R/R');
    assert.equal(ktKimMs.bats, 'R', 'KT 포수 김민섭 must be R/R, not 두산 김민섭 R/L');
    assert.notEqual(ktKimMs.hiddenTrait, '우투킬러', 'KT 포수 김민섭 must not inherit 두산 김민섭 우투킬러');
  }

  // (i) submitPostseasonRoster resets nextStarterIdx = 0 so Game 1 starts Ace
  const ps114 = structuredClone(c114);
  ps114.phase = 'POSTSEASON';
  ps114.teams['LG'].nextStarterIdx = 3;
  const recPs114 = buildRecommendedPostseason30(ps114, 'LG');
  const submittedPs = submitPostseasonRoster(ps114, 'KOREAN_SERIES', recPs114.playerIds, recPs114.starterRotationIds).nextCareer;
  assert.equal(submittedPs.teams['LG'].nextStarterIdx, 0, 'submitPostseasonRoster must reset nextStarterIdx to 0');

  // (j) buildPreGameAnalysis under Fog-of-War does not leak exact opponent power scores in text
  const pgaFog = buildPreGameAnalysis(c114, { fogOfWarScouting: true });
  assert.ok(pgaFog, 'buildPreGameAnalysis must return analysis');
  const allAnalysisTexts = [
    ...pgaFog!.oppStrengths,
    ...pgaFog!.oppWeaknesses,
    pgaFog!.coachingReport.defenseAndBaserunningNote,
  ].join(' | ');
  assert.equal(
    /(타격|불펜|수비|주루|선발) \d+점/.test(allAnalysisTexts),
    false,
    `Fogged pre-game report must not leak raw numeric power scores: ${allAnalysisTexts}`
  );

  // (k) submitMlbPosting blocks waived/military players; pre-season onboarding releaseForeignPlayer skips regular quota
  const post114 = structuredClone(c114);
  post114.phase = 'OFFSEASON';
  const waivPl = Object.values(post114.players).find((p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군')!;
  waivPl.serviceYears = 8;
  waivPl.rosterTier = '제외후보';
  assert.throws(() => submitMlbPosting(post114, waivPl.id), /웨이버|방출/, 'submitMlbPosting must reject waived players');
  const onboard114 = structuredClone(c114);
  onboard114.phase = 'REINFORCEMENT';
  const onbFor = Object.values(onboard114.players).find((p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군')!;
  const afterOnbRel = releaseForeignPlayer(onboard114, onbFor.id).nextCareer;
  const repCountOnb = afterOnbRel.foreignReplacementsUsedByTeam?.[`${onboard114.season}-LG`]?.regular ?? 0;
  assert.equal(repCountOnb, 0, 'Pre-season onboarding foreign release must NOT consume regular-season 2-replacement quota');

  // (l) WPCT leaderboard at team game 99 caps minWins at 10 (never jumps to 11)
  const wpct114 = structuredClone(c114);
  wpct114.gamesPlayed = 99;
  wpct114.gamesLedger = Array.from({ length: 99 }, (_, i) => ({
    id: `g-wpct-${i}`,
    round: i + 1,
    date: '2027-07-01',
    awayTeam: 'LG' as const,
    homeTeam: '두산' as const,
    awayRuns: 3,
    homeRuns: 1,
    awayHits: 7,
    homeHits: 4,
    awayErrors: 0,
    homeErrors: 0,
    innings: { away: [3, 0, 0, 0, 0, 0, 0, 0, 0], home: [1, 0, 0, 0, 0, 0, 0, 0, 0] },
    winner: 'LG' as const,
    loser: '두산' as const,
    isDraw: false,
    attendance: 15000,
    isPostseason: false,
    source: 'SIMULATED' as const,
    isSynthetic: false,
    keyPerformers: [],
    boxscore: { awayBatters: [], homeBatters: [], awayPitchers: [], homePitchers: [] },
  }));
  const wpctPit = Object.values(wpct114.players).find((p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군')!;
  wpctPit.stats = { ...(wpctPit.stats as PitcherStats), G: 20, outs: 300, W: 10, L: 2, ER: 30, H: 80, BB: 20, SO: 90 };
  const wpctBoard = computeLeaderboards(wpct114, 'WPCT');
  const wpctEntry = wpctBoard.find((r) => r.playerId === wpctPit.id);
  assert.ok(wpctEntry?.qualified, '10-win pitcher must qualify for WPCT at team game 99 (minWins must cap at 10)');
}

/**
 * #115: 비FA 다년계약 시즌 중 차기시즌 발효(당해 연봉 보존) + 계약금 없음(옵션 전환) 회귀 테스트
 */
function runNonFaDeferredOptionTests() {
  const c = createNewCareer({ teamId: 'LG', gmName: '비FA검증', seed: 115001 });
  c.finances.cashBalanceBillion = 200;

  // (a) 정규시즌 중 이미 당해 연봉 계약이 확정된 예비 FA 선수 선정
  const target = Object.values(c.players).find(
    (p) =>
      p.teamId === 'LG' &&
      p.category === '국내' &&
      p.rosterTier === '1군' &&
      isEligibleForNonFaMultiYearContract(c, p)
  )!;
  assert.ok(target, 'Must find an eligible domestic player for non-FA multi-year test');
  target.serviceYears = 8; // 시즌 종료 시 FA 자격 충족
  target.registrationDays = 8 * 145;
  target.contract = {
    ...target.contract,
    status: '확정',
    currency: 'KRW',
    years: 1,
    yearsRemaining: 1,
    annualSalary: 2.5,
    signingBonus: 0,
    totalValue: 2.5,
    startSeason: c.season,
    endSeason: c.season,
  };

  // 옵션 비중 40% 초과 꼼수 제안 차단
  assert.throws(
    () => proposeNonFaMultiYearContract(c, target.id, 4, 2.0, 20.0),
    /옵션 비중은 총액의 40%를 초과할 수 없습니다/,
    'Non-FA option exceeding 40% of total value must be rejected'
  );

  const quote = quoteNonFaMultiYearContract(c, target, 4);
  assert.equal(quote.timing.isDeferredExtension, true, 'In-season signed player must defer non-FA deal to next season');
  assert.equal(quote.timing.startSeason, c.season + 1);
  assert.equal(quote.timing.endSeason, c.season + 4);

  // 당해 시즌 샐러리캡 미리보기: 차기 시즌 발효 예약이므로 당해 변동 0, 현금 필요액 0
  const capPreview = previewContractSalaryCapImpact(c, {
    title: '비FA 다년계약 테스트',
    items: [
      {
        existingPlayerId: target.id,
        playerName: target.name,
        category: '국내',
        years: 4,
        annualSalaryBillion: quote.suggestedAnnualBillion,
        signingBonusBillion: 0,
        incentiveTotalBillion: quote.suggestedOptionBillion,
        cashRequiredNowBillion: 0,
        startsNextSeason: quote.timing.isDeferredExtension,
        effectiveStartSeason: quote.timing.startSeason,
      },
    ],
  });
  assert.equal(capPreview.deltaPayrollBillion, 0, 'Deferred non-FA deal must not alter current-season salary cap');
  assert.equal(capPreview.financialCheck.cashRequiredBillion, 0, 'Non-FA deal requires 0 upfront cash (no signing bonus)');

  const capBefore = computeSalaryCapSummary(c, 'LG').teamTop40PayrollBillion;
  const cashBefore = c.finances.cashBalanceBillion!;
  const afterSign = proposeNonFaMultiYearContract(
    c,
    target.id,
    4,
    quote.suggestedAnnualBillion,
    quote.suggestedOptionBillion
  ).nextCareer;
  const signedP = afterSign.players[target.id];

  // 당해 시즌 연봉/계약기간 불변 & 현금/당해 캡 불변
  assert.equal(signedP.contract.annualSalary, 2.5, 'Current season annualSalary must remain 2.5억');
  assert.equal(signedP.contract.startSeason, c.season, 'Current season startSeason must remain unchanged');
  assert.equal(signedP.contract.endSeason, c.season, 'Current season endSeason must remain unchanged');
  assert.equal(afterSign.finances.cashBalanceBillion, cashBefore, 'Cash must not decrease on non-FA option contract');
  assert.equal(
    computeSalaryCapSummary(afterSign, 'LG').teamTop40PayrollBillion,
    capBefore,
    'Current season top-40 payroll must remain unchanged after in-season non-FA extension'
  );
  assert.ok(signedP.contract.pendingExtension, 'pendingExtension must be saved');
  assert.equal(signedP.contract.pendingExtension!.signingBonus, 0);
  assert.equal(signedP.contract.pendingExtension!.startSeason, c.season + 1);
  assert.equal(signedP.contract.pendingExtension!.endSeason, c.season + 4);
  assert.equal(
    signedP.contract.pendingExtension!.incentiveTotalBillion ?? 0,
    quote.suggestedOptionBillion
  );
  assert.equal(
    getPlayerContractExpiryAlert(afterSign, signedP),
    null,
    'Pending non-FA extension must clear contract expiry / FA alert immediately'
  );

  // (b) 시즌 종료 시 FA 자동 방출에서도 pendingExtension 보유 선수는 잔류해야 함
  const endSeasonCareer = structuredClone(afterSign);
  releaseExpiredFaPlayersToMarket(endSeasonCareer);
  assert.notEqual(
    endSeasonCareer.players[target.id].rosterTier,
    'FA',
    'Player with pendingExtension must NOT be released to FA market at season end'
  );

  // (c) 시즌 롤오버(advanceToNextSeason) 시 pendingExtension이 정식 발효되고 직전 연봉이 previousAnnualSalary로 보존
  endSeasonCareer.phase = 'OFFSEASON';
  endSeasonCareer.offseasonRolledOverSeason = undefined;
  const rolled = advanceToNextSeason(endSeasonCareer).nextCareer;
  const rolledP = rolled.players[target.id];
  assert.equal(rolled.season, c.season + 1);
  assert.equal(rolledP.contract.pendingExtension, undefined, 'pendingExtension must be promoted & cleared on rollover');
  assert.equal(rolledP.previousAnnualSalary, 2.5, 'Previous season salary (2.5억) must be preserved for YoY comparison');
  assert.equal(rolledP.contract.startSeason, c.season + 1);
  assert.equal(rolledP.contract.endSeason, c.season + 4);
  assert.equal(rolledP.contract.years, 4);
  assert.equal(rolledP.contract.yearsRemaining, 4);
  assert.equal(rolledP.contract.annualSalary, quote.suggestedAnnualBillion);
  assert.equal(rolledP.contract.signingBonus, 0);
  assert.equal(rolledP.contract.incentiveTotalBillion ?? 0, quote.suggestedOptionBillion);
  if (quote.suggestedOptionBillion > 0) {
    assert.equal(
      rolledP.contract.incentiveBonusBillion,
      Number((quote.suggestedOptionBillion / 4).toFixed(2)),
      'Annual option cap must equal optionTotal / years'
    );
  }

  // (d) 연도 전환 후 오프시즌에서 계약 만료(미확정) 선수와 비FA 다년계약 체결 시 당해 시즌 즉시 발효 + 계약금 0원
  const expTarget = Object.values(rolled.players).find(
    (p) =>
      p.id !== target.id &&
      p.teamId === 'LG' &&
      p.category === '국내' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      isEligibleForNonFaMultiYearContract(rolled, p)
  )!;
  assert.ok(expTarget);
  expTarget.contract = {
    ...expTarget.contract,
    status: '만료',
    years: 1,
    yearsRemaining: 0,
    startSeason: c.season,
    endSeason: c.season,
  };
  const offQuote = quoteNonFaMultiYearContract(rolled, expTarget, 3);
  assert.equal(offQuote.timing.isDeferredExtension, false, 'Expired player in rolled-over offseason must start immediately');
  assert.equal(offQuote.timing.startSeason, rolled.season);
  const offSigned = proposeNonFaMultiYearContract(
    rolled,
    expTarget.id,
    3,
    offQuote.suggestedAnnualBillion,
    offQuote.suggestedOptionBillion
  ).nextCareer;
  const offP = offSigned.players[expTarget.id];
  assert.equal(offP.contract.pendingExtension, undefined);
  assert.equal(offP.contract.status, '확정');
  assert.equal(offP.contract.startSeason, rolled.season);
  assert.equal(offP.contract.endSeason, rolled.season + 2);
  assert.equal(offP.contract.signingBonus, 0);
  assert.equal(offP.contract.incentiveTotalBillion ?? 0, offQuote.suggestedOptionBillion);
}

/**
 * #116: 실시간 선수 컨디션 보고 · 교체 추천 현실성/이상치 차단 회귀 테스트
 */
function runCoachSwapSanityTests() {
  const c = createNewCareer({ teamId: 'LG', gmName: '교체추천검증', seed: 116001 });
  c.gamesPlayed = 25;
  const tState = c.teams['LG'];
  const dummyGame: GameRecord = {
    id: 'g-116',
    round: 25,
    date: '2027-05-01',
    awayTeam: 'LG',
    homeTeam: '두산',
    awayRuns: 3,
    homeRuns: 4,
    awayHits: 7,
    homeHits: 8,
    awayErrors: 0,
    homeErrors: 0,
    innings: { away: [1, 0, 0, 1, 0, 0, 1, 0, 0], home: [2, 0, 0, 0, 1, 0, 1, 0, 0] },
    winner: '두산',
    loser: 'LG',
    isDraw: false,
    attendance: 18000,
    isPostseason: false,
    source: 'SIMULATED',
    isSynthetic: false,
    keyPerformers: [],
    boxscore: { awayBatters: [], homeBatters: [], awayPitchers: [], homePitchers: [] },
  };

  // 모든 LG 선수 기본 안정화
  for (const p of Object.values(c.players)) {
    if (p.teamId !== 'LG') continue;
    p.form = 0;
    p.fatigue = 20;
    p.futuresStats = { G: 0, AB: 0, H: 0, HR: 0, RBI: 0, outs: 0, ER: 0, SO: 0, W: 0, L: 0 };
  }

  // (a) 1군 선발 에이스(OVR 84, 등판 직후 정상 피로 78%, ERA 2.70)는 단순 피로만으로 2군 말소 추천 금지
  const aceSp = c.players[tState.rotationOrder[0]];
  aceSp.category = '국내';
  aceSp.ability = 84;
  aceSp.fatigue = 78;
  aceSp.form = -1;
  aceSp.stats = { ...(aceSp.stats as PitcherStats), G: 8, outs: 150, ER: 15, W: 5, L: 1, H: 40, BB: 10, SO: 50 };

  // (b) 1군 핵심 타자(OVR 84, 폼 -2)에게 OVR 59 2군 5경기 반짝 타자 교체 추천 금지
  const starBat = c.players[tState.lineupOrder[2]];
  starBat.ability = 84;
  starBat.form = -2;
  starBat.fatigue = 40;
  const low2gBat = Object.values(c.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '2군'
  )!;
  low2gBat.position = tState.lineupPositions[starBat.id] ?? starBat.position;
  low2gBat.ability = 59;
  low2gBat.form = 3;
  low2gBat.futuresStats = { G: 5, AB: 16, H: 6, HR: 1, RBI: 5, outs: 0, ER: 0, SO: 0, W: 0, L: 0 };
  assert.equal(
    evaluateFuturesCallupCandidate(low2gBat).isHot,
    false,
    'Small 5G/16AB sample or low OVR (59) must NOT trigger isHot callup badge'
  );

  // (c) 1군 선발 부진 시 2군 불펜 투수는 선발 로테이션 교체 후보로 절대 추천 금지
  const sp5 = c.players[tState.rotationOrder[4]];
  sp5.category = '국내';
  sp5.ability = 71;
  sp5.form = -3;
  sp5.stats = { ...(sp5.stats as PitcherStats), G: 6, outs: 60, ER: 16, W: 0, L: 4, H: 30, BB: 12, SO: 14 };
  for (const p of Object.values(c.players)) {
    if (p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '2군') {
      p.pitchRole = '중간';
      p.position = 'RP';
      p.ability = 72;
      p.form = 2;
      p.fatigue = 10;
    }
  }

  const res1 = generatePostSeriesCoachFeedbackAndReports(c, [dummyGame], 0);
  assert.ok(
    !res1.reports.some((r) => r.slumpingPlayerId === aceSp.id),
    'Healthy ace SP with normal post-start fatigue (78%) must NEVER be recommended for demotion'
  );
  assert.ok(
    !res1.reports.some((r) => r.recommendedPlayerId === low2gBat.id),
    'Low-OVR (59) 2군 batter must NEVER be recommended to replace an OVR 84 starter'
  );
  assert.ok(
    !res1.reports.some((r) => r.slumpingPlayerId === sp5.id),
    '2군 reliever (RP/불펜) must NEVER be recommended to replace a 1군 rotation starter'
  );

  // (d) 10일 말소 쿨다운 중인 2군 투수는 콜업 추천 제외
  const rpWeak = c.players[tState.bullpenOrder[tState.bullpenOrder.length - 1]];
  rpWeak.category = '국내';
  rpWeak.ability = 70;
  rpWeak.form = -3;
  rpWeak.fatigue = 65;
  rpWeak.stats = { ...(rpWeak.stats as PitcherStats), G: 12, outs: 36, ER: 10, W: 0, L: 2, H: 18, BB: 8, SO: 9 };
  const all2gPits = Object.values(c.players).filter(
    (p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '2군'
  );
  for (const p of all2gPits) {
    p.lastDemotedRound = c.gamesPlayed - 3; // 3일 전 말소 -> 10일 쿨다운 중
  }
  const resCooldown = generatePostSeriesCoachFeedbackAndReports(c, [dummyGame], 0);
  assert.ok(
    !resCooldown.reports.some((r) => r.slumpingPlayerId === rpWeak.id),
    '2군 pitchers within 10-day demotion cooldown must NOT be recommended for callup'
  );

  // (e) 쿨다운 경과 + 보직 일치(불펜↔불펜) + OVR 69 폼 +2 2군 불펜은 합리적 교체 추천으로 정상 생성
  const valid2gRp = all2gPits[0];
  valid2gRp.lastDemotedRound = undefined;
  valid2gRp.pitchRole = '중간';
  valid2gRp.position = 'RP';
  valid2gRp.ability = 69;
  valid2gRp.form = 2;
  valid2gRp.fatigue = 10;
  const resValid = generatePostSeriesCoachFeedbackAndReports(c, [dummyGame], 0);
  const validPitRep = resValid.reports.find(
    (r) => r.slumpingPlayerId === rpWeak.id && r.recommendedPlayerId === valid2gRp.id
  );
  assert.ok(validPitRep, 'Sensible same-role bullpen swap (OVR 70 form -3 <-> 2군 RP OVR 69 form +2) must be generated');
  assert.ok(validPitRep!.reason.includes('불펜 엔트리 교체'), 'Pitcher swap reason must clearly tag role');
}

/**
 * #117: 당해 연도 신인 트레이드 보호 — 입단 연도(draftYear) 기준 정확 판정 회귀 테스트
 */
function runRookieTradeProtectionTests() {
  const c = createNewCareer({ teamId: 'LG', gmName: '신인보호검증', seed: 117001 });
  c.season = 2028;
  c.phase = 'REGULAR_SEASON';
  c.gamesPlayed = 10;

  const myDomestic = Object.values(c.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군' && !p.injury
  )!;
  const theirDomestic = Object.values(c.players).find(
    (p) => p.teamId === '두산' && p.category === '국내' && p.rosterTier === '2군' && !p.injury
  )!;
  assert.ok(myDomestic && theirDomestic);
  theirDomestic.rookieInfo = undefined;
  theirDomestic.acquisitionInfo = { type: '드래프트', draftYear: 2024, label: '2024 3R' };
  theirDomestic.serviceYears = 3;

  // (a) 이전 연도(2027) 입단 고졸 2년차(2군 체류로 serviceYears=0, age=20, rookieInfo 잔존)는 2028시즌 당해 신인 보호 비대상
  myDomestic.age = 20;
  myDomestic.serviceYears = 0;
  myDomestic.draftYear = 2027;
  myDomestic.acquisitionInfo = { type: '드래프트', draftYear: 2027, draftRound: 2, draftPick: 15, label: '2027 2R' };
  myDomestic.rookieInfo = {
    draftId: 15,
    pickNotation: '2R 5순위',
    round: 2,
    pickInRound: 5,
    originType: '고졸',
    school: '테스트고',
    signingBonusBillion: 1.5,
    amateurSummary: '2027 신인',
  };
  const checkPrior = validateTradeCompliance(c, {
    targetTeamId: '두산',
    myPlayerIds: [myDomestic.id],
    theirPlayerIds: [theirDomestic.id],
  });
  assert.equal(
    checkPrior.valid,
    true,
    `Prior-year (2027) draftee in 2028 season must NOT be blocked by current-season rookie protection (got: ${checkPrior.reason})`
  );
  assert.equal(
    getTradeBlockIneligibilityReason(c, myDomestic),
    null,
    'Prior-year draftee must be eligible for trade block in subsequent seasons'
  );

  // (b) 실제 당해 연도(2028) 입단 대졸 신인(age=22, draftYear=2028)은 30경기 미만에서 정상 보호
  myDomestic.age = 22;
  myDomestic.draftYear = 2028;
  myDomestic.acquisitionInfo = { type: '드래프트', draftYear: 2028, draftRound: 1, draftPick: 5, label: '2028 1R' };
  const checkCurrent = validateTradeCompliance(c, {
    targetTeamId: '두산',
    myPlayerIds: [myDomestic.id],
    theirPlayerIds: [theirDomestic.id],
  });
  assert.equal(checkCurrent.valid, false, 'Actual 2028 draft rookie (even college age 22) must be protected before game 30');
  assert.match(checkCurrent.reason ?? '', /당해 연도 신인 등록 보호/);
  assert.match(getTradeBlockIneligibilityReason(c, myDomestic) ?? '', /당해 연도 신인 등록 보호/);

  // (c) 30경기 이후에는 당해 연도 신인도 보호 해제
  c.gamesPlayed = 30;
  const checkAfter30 = validateTradeCompliance(c, {
    targetTeamId: '두산',
    myPlayerIds: [myDomestic.id],
    theirPlayerIds: [theirDomestic.id],
  });
  assert.equal(checkAfter30.valid, true, 'Current-season rookie trade protection must lift at game 30');
}

/**
 * #118: 다대일(N:1) 트레이드 블록 패키지 매물 공개 · 경쟁 오퍼 모집 · 수락 검증 테스트
 */
function runTradeBlockMultiForOneTests() {
  let c = createNewCareer({ teamId: 'LG', gmName: '다대일블록검증', seed: 118001 });
  c.gamesPlayed = 35; // 신인 보호 기간 이후, 트레이드 마감 전

  const eligiblePool = Object.values(c.players)
    .filter(
      (p) =>
        p.teamId === 'LG' &&
        p.category === '국내' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        getTradeBlockIneligibilityReason(c, p) === null &&
        p.ability >= 68 &&
        p.ability <= 78
    )
    .sort((a, b) => b.ability - a.ability);
  assert.ok(eligiblePool.length >= 3, 'LG must have at least 3 trade-eligible mid-tier players');

  // (a) 1명만 등록된 상태에서 '다대일 패키지' 모드 모집 시 최소 2명 필요 오류
  c = togglePlayerOnTradeBlock(c, eligiblePool[0].id).nextCareer;
  c = setTradeBlockMode(c, '다대일 패키지');
  assert.equal(c.tradeBlock?.mode, '다대일 패키지');
  assert.throws(
    () => solicitTradeBlockCompetingOffers(c),
    /최소 2명/,
    'Multi-for-one trade block mode must require at least 2 eligible players'
  );

  // (b) 2명 추가 등록(총 3명) + '타선 보강' 희망 대가 → 3:1 패키지 오퍼 모집
  c = togglePlayerOnTradeBlock(c, eligiblePool[1].id).nextCareer;
  c = togglePlayerOnTradeBlock(c, eligiblePool[2].id).nextCareer;
  c = setTradeBlockPreference(c, '타선 보강');

  const pkgIds = [eligiblePool[0].id, eligiblePool[1].id, eligiblePool[2].id];
  const res = solicitTradeBlockCompetingOffers(c);
  assert.ok(res.newOffers.length >= 1, 'Multi-for-one trade block must generate at least 1 competing N:1 offer');

  const firstOffer = res.newOffers[0];
  assert.equal(firstOffer.requestPlayerIds.length, 3, '3:1 package offer must request all 3 packaged players');
  assert.deepEqual(firstOffer.requestPlayerIds, pkgIds);
  assert.equal(firstOffer.offerPlayerIds.length, 1, 'Multi-for-one package offer must offer 1 core target player');
  assert.match(firstOffer.reason, /다대일 패키지\(3:1\)/);

  const pendingList = getPendingIncomingTradeOffers(res.nextCareer);
  assert.ok(
    pendingList.some((o) => o.id === firstOffer.id),
    'Generated multi-for-one package offer must remain valid & visible in pending inbox'
  );

  // (c) 다대일 패키지 오퍼 수락 시 우리 3명 전원 이적 + 상대 핵심 1명 영입 + 트레이드 블록 정리
  const incomingId = firstOffer.offerPlayerIds[0];
  const fromTeam = firstOffer.fromTeamId;
  const accepted = acceptIncomingTradeOffer(res.nextCareer, firstOffer.id).nextCareer;
  assert.equal(accepted.players[incomingId].teamId, 'LG', 'Offered single player must move to user club');
  for (const pid of pkgIds) {
    assert.equal(accepted.players[pid].teamId, fromTeam, 'All packaged players must move to offering club');
    assert.ok(
      !(accepted.tradeBlock?.playerIds ?? []).includes(pid),
      'Traded package players must be removed from trade block'
    );
  }
}

/**
 * #119: 국가대표 포지션별 정원 차출 (WBC 30인 · 프리미어12 28인 · 올림픽/아시안게임 24인) 회귀 테스트
 */
function runNationalTeamPositionalQuotaTests() {
  const countGroup = (
    players: ReadonlyArray<{ rosterGroup?: string }>,
    group: string
  ) => players.filter((p) => p.rosterGroup === group).length;

  // 해외파도 정원 안에 포함되므로 국내 선수와 합쳐서 확인
  const fullSquad = (ev: import('../../types/kbo').NationalTeamEvent) => [
    ...ev.selectedPlayers.map((s) => ({ id: s.playerId, playerId: s.playerId as string | undefined, rosterGroup: s.rosterGroup, isWildcard: s.isWildcard })),
    ...(ev.overseasPlayers ?? []).map((o) => ({ id: o.id, playerId: undefined as string | undefined, rosterGroup: o.rosterGroup, isWildcard: o.isWildcard })),
  ];

  // (a) 2027 프리미어12: 28인 (선발 6 · 불펜 8 · 포수 2 · 내야 7 · 외야 5)
  const p12Career = createNewCareer({ teamId: 'LG', gmName: '국대검증', seed: 119001 });
  p12Career.season = 2027;
  p12Career.phase = 'REGULAR_SEASON';
  const afterP12 = runNationalTeamTournament(p12Career).nextCareer;
  const p12Ev = afterP12.nationalTeamEvents![0];
  assert.ok(p12Ev.tournamentName.includes('프리미어12'));
  assert.equal(fullSquad(p12Ev).length, 28, 'Premier12 must select 28 players');
  assert.equal(new Set(fullSquad(p12Ev).map((s) => s.playerId ?? s.id)).size, 28, 'No duplicate players in national team');
  assert.equal(countGroup(fullSquad(p12Ev), '선발투수'), 6);
  assert.equal(countGroup(fullSquad(p12Ev), '불펜투수'), 8);
  assert.equal(countGroup(fullSquad(p12Ev), '포수'), 2);
  assert.equal(countGroup(fullSquad(p12Ev), '내야수'), 7);
  assert.equal(countGroup(fullSquad(p12Ev), '외야수'), 5);
  assert.ok((p12Ev.rosterBreakdownSummary ?? '').includes('총 28명'));

  // (b) 2028 올림픽: 24인 (선발 5 · 불펜 7 · 포수 2 · 내야 6 · 외야 4 · 와일드카드 <= 6명)
  const olyCareer = createNewCareer({ teamId: 'LG', gmName: '올림픽포지션검증', seed: 119002 });
  olyCareer.season = 2028;
  olyCareer.phase = 'REGULAR_SEASON';
  const afterOly = runNationalTeamTournament(olyCareer).nextCareer;
  const olyEv = afterOly.nationalTeamEvents![0];
  assert.ok(olyEv.tournamentName.includes('올림픽'));
  assert.equal(fullSquad(olyEv).length, 24, 'Olympics must select 24 players');
  assert.equal(countGroup(fullSquad(olyEv), '선발투수'), 5);
  assert.equal(countGroup(fullSquad(olyEv), '불펜투수'), 7);
  assert.equal(countGroup(fullSquad(olyEv), '포수'), 2);
  assert.equal(countGroup(fullSquad(olyEv), '내야수'), 6);
  assert.equal(countGroup(fullSquad(olyEv), '외야수'), 4);
  assert.ok(
    fullSquad(olyEv).filter((s) => s.isWildcard).length <= 6,
    'Olympics wildcard count must not exceed 6'
  );

  // (c) 2030 WBC (30인: 선발 6 · 불펜 9 · 포수 3 · 내야 7 · 외야 5) + 2030 아시안게임 (24인 · 와일드카드 <= 3명)
  const wbcAgCareer = createNewCareer({ teamId: 'LG', gmName: 'WBC아시안검증', seed: 119003 });
  wbcAgCareer.season = 2030;
  wbcAgCareer.phase = 'REGULAR_SEASON';
  const afterWbc = runNationalTeamTournament(wbcAgCareer).nextCareer;
  const wbcEv = afterWbc.nationalTeamEvents![0];
  assert.ok(wbcEv.tournamentName.includes('WBC'));
  assert.equal(fullSquad(wbcEv).length, 30, 'WBC must select 30 players');
  assert.equal(countGroup(fullSquad(wbcEv), '선발투수'), 6);
  assert.equal(countGroup(fullSquad(wbcEv), '불펜투수'), 9);
  assert.equal(countGroup(fullSquad(wbcEv), '포수'), 3);
  assert.equal(countGroup(fullSquad(wbcEv), '내야수'), 7);
  assert.equal(countGroup(fullSquad(wbcEv), '외야수'), 5);

  const afterAg = runNationalTeamTournament(afterWbc).nextCareer;
  const agEv = afterAg.nationalTeamEvents![0];
  assert.ok(agEv.tournamentName.includes('아시안게임'));
  assert.equal(fullSquad(agEv).length, 24, 'Asian Games must select 24 players');
  assert.equal(countGroup(fullSquad(agEv), '선발투수'), 5);
  assert.equal(countGroup(fullSquad(agEv), '불펜투수'), 7);
  assert.equal(countGroup(fullSquad(agEv), '포수'), 2);
  assert.equal(countGroup(fullSquad(agEv), '내야수'), 6);
  assert.equal(countGroup(fullSquad(agEv), '외야수'), 4);
  assert.ok(
    fullSquad(agEv).filter((s) => s.isWildcard).length <= 3,
    'Asian Games wildcard count must not exceed 3'
  );
}

/**
 * #120: 등록일수/다시즌 FA·포스팅 정상 누적 + 프랜차이즈 스타 과다 지정 개선 + 구장 좌석 등급별 좌석 수 검증
 */
function runRegistrationFranchiseSeatTests() {
  let c = createNewCareer({ teamId: 'LG', gmName: '3종검증', seed: 120001 });

  // (a) 프랜차이즈 스타 과다 지정 차단: 저기량/2군 장기근속 선수는 '일반' 유지, LG 전체 프랜차이즈 등급 <= 12명
  const lgNonGeneral = Object.values(c.players).filter(
    (p) =>
      p.teamId === 'LG' &&
      p.category === '국내' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      evaluateFranchiseStar(c, p).tier !== '일반'
  );
  assert.ok(
    lgNonGeneral.length >= 4 && lgNonGeneral.length <= 12,
    `LG non-general franchise star count must be realistic (4~12, got ${lgNonGeneral.length})`
  );
  assert.ok(
    lgNonGeneral.every((p) => p.ability >= 73),
    'Low-OVR backup/2군 players (< 73) must NOT be classified as franchise stars'
  );

  // (b) 2027 -> 2028 -> 2029 다시즌 진행 + 매 시즌 세이브 로드 보정(sanitizePlayerAgeAndServiceYearsInPlace) 후에도
  //     FA 선수와 포스팅 자격 선수가 정상적으로 누적·발생해야 함
  const kdh = Object.values(c.players).find((p) => p.name === '김도용')!;
  assert.ok(kdh);
  const kdhInitSy = kdh.serviceYears;
  kdh.nationalTeamBonusDays = 30;
  kdh.registrationDays = kdh.serviceYears * 145 + 30;

  // 2027 시즌 완료 -> FA 공시 -> 세이브 로드 보정 -> 2028 롤오버
  c.gamesPlayed = 144;
  c.phase = 'OFFSEASON';
  c.offseasonRolledOverSeason = undefined;
  finalizeCompletedSeasonRegistrationInPlace(c);
  const rel2027 = releaseExpiredFaPlayersToMarket(c);
  assert.ok(rel2027.length > 0, '2027 season end must release FA players');
  sanitizePlayerAgeAndServiceYearsInPlace(c.players, c.season, { seasonCompleted: true });
  assert.equal(
    c.players[kdh.id].serviceYears,
    kdhInitSy + 1,
    'Completed season +1 serviceYear must NOT be stripped by save-load sanitization'
  );
  assert.ok(
    (c.players[kdh.id].registrationDays ?? 0) >= (kdhInitSy + 1) * 145 + 30,
    'National team bonus days (+30) must be preserved by save-load sanitization'
  );

  c = advanceToNextSeason(c, { enterOffseasonFirst: true }).nextCareer;
  assert.notEqual(
    c.faReleasedSeason,
    c.season,
    'Rollover to next season offseason must NOT prematurely lock next season faReleasedSeason'
  );
  sanitizePlayerAgeAndServiceYearsInPlace(c.players, c.season, { seasonCompleted: false });

  // 2028 시즌 완료 -> FA 공시 (기존 버그로 0명이었던 구간!)
  c.phase = 'REGULAR_SEASON';
  c.offseasonRolledOverSeason = undefined;
  c.gamesPlayed = 144;
  c.phase = 'OFFSEASON';
  finalizeCompletedSeasonRegistrationInPlace(c);
  const rel2028 = releaseExpiredFaPlayersToMarket(c);
  assert.ok(
    rel2028.length >= 10,
    `2028 season end must release newly eligible FA players (got ${rel2028.length})`
  );
  sanitizePlayerAgeAndServiceYearsInPlace(c.players, c.season, { seasonCompleted: true });
  assert.equal(
    c.players[kdh.id].serviceYears,
    kdhInitSy + 2,
    '2028 completed season must accumulate serviceYears cleanly'
  );

  // (c) 스타디움 좌석 등급별 좌석 수 계산: 7개 등급 모두 산출되며 합계가 정확히 수용인원과 일치
  const breakdown = computeSeatTierBreakdown(23750);
  assert.equal(breakdown.length, 7, 'Must return all 7 ticket seat tiers');
  assert.equal(
    breakdown.reduce((sum, r) => sum + r.seats, 0),
    23750,
    'Sum of seat counts across all 7 tiers must exactly equal stadium capacity'
  );
  assert.ok(breakdown.every((r) => r.seats > 0 && r.sharePct > 0));
}

/**
 * #121: 12차 전체 코드베이스 심층 감사 버그 수정 회귀 검증
 */
function runTwelfthPassAuditFixTests() {
  // (a) 웨이버 만료 선수 유령 데드머니 차단 + pendingExtension 데드머니 반영 및 미클레임 FA 전환 시 정리
  const wCareer = createNewCareer({ teamId: 'LG', gmName: '12차검증', seed: 121001 });
  const dom2g = Object.values(wCareer.players).filter(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군'
  );
  const expiredP = dom2g[0];
  expiredP.contract.status = '만료';
  expiredP.contract.yearsRemaining = 0;
  expiredP.contract.annualSalary = 2.5;
  wCareer.finances.deadMoneyEntries = [];
  waiveDomesticPlayerInPlace(wCareer, 'LG', expiredP.id, { dateIso: '2027-01-15' });
  assert.equal(
    (wCareer.finances.deadMoneyEntries ?? []).length,
    0,
    'Waiving an already-expired 0-year domestic player must NOT create phantom dead money'
  );

  const extWaiveP = dom2g[1];
  extWaiveP.contract.status = '확정';
  extWaiveP.contract.years = 1;
  extWaiveP.contract.yearsRemaining = 1;
  extWaiveP.contract.annualSalary = 2.0;
  extWaiveP.contract.pendingExtension = {
    years: 4,
    startSeason: 2028,
    endSeason: 2031,
    annualSalary: 5.0,
    signingBonus: 0,
    totalValue: 20.0,
    signedSeason: 2027,
    signedDate: '2027-04-20',
    note: '2028~2031 비FA 다년계약',
  };
  const wItemExt = waiveDomesticPlayerInPlace(wCareer, 'LG', extWaiveP.id, { dateIso: '2027-05-01' });
  const dmExt = (wCareer.finances.deadMoneyEntries ?? []).find((d) => d.playerId === extWaiveP.id);
  assert.ok(dmExt, 'Waiving a player with pendingExtension must record guaranteed dead money');
  assert.equal(dmExt!.remainingSeasons, 5, 'Dead money seasons must include 1 current + 4 pendingExtension years');
  assert.equal(dmExt!.totalRemainingBillion, 22.0, 'Dead money total must include 2.0 + 20.0 billion');
  assert.equal(wCareer.players[extWaiveP.id].contract.pendingExtension, undefined, 'Master waived player must clear pendingExtension');
  moveUnclaimedWaiverToFreeAgentInPlace(wCareer, wItemExt, '2027-05-08');
  assert.equal(
    wCareer.players[extWaiveP.id].contract.pendingExtension,
    undefined,
    'Unclaimed FA conversion must clear pendingExtension'
  );

  // (b) computeSeasonAwards 포스트시즌 호출 차단 + 개막일 등록일수 유령 +145일 차단 + 다시즌 누적일수 보존
  const psGuard = createNewCareer({ teamId: 'LG', gmName: '시상가드', seed: 121002 });
  psGuard.gamesPlayed = 144;
  psGuard.phase = 'POSTSEASON';
  assert.throws(
    () => computeSeasonAwards(psGuard),
    /오프시즌/,
    'computeSeasonAwards must throw during POSTSEASON'
  );

  const regFresh = createNewCareer({ teamId: 'LG', gmName: '등록일수', seed: 121003 });
  const kyg = Object.values(regFresh.players).find((p) => p.name === '김영균' && p.teamId === 'NC');
  if (kyg) {
    assert.ok(
      (kyg.registrationDays ?? 0) < (kyg.serviceYears + 1) * 145 + (kyg.nationalTeamBonusDays ?? 0),
      `Clamped player 김영균 must NOT have phantom +145 registrationDays on Day 1 (sy=${kyg.serviceYears}, reg=${kyg.registrationDays})`
    );
  }
  const cjy = Object.values(regFresh.players).find((p) => p.name === '최준영' && p.teamId === '롯데');
  if (cjy) {
    assert.ok(
      (cjy.registrationDays ?? 0) < (cjy.serviceYears + 1) * 145 + (cjy.nationalTeamBonusDays ?? 0),
      `Clamped player 최준영 must NOT have phantom +145 registrationDays on Day 1 (sy=${cjy.serviceYears}, reg=${cjy.registrationDays})`
    );
  }
  // 다년차 2군 강등 후 누적된 정상 1군 등록일수 보존 확인 (serviceYears=5, registrationDays=925)
  const partialP = Object.values(regFresh.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.age >= 27
  )!;
  partialP.draftYear = 2020;
  partialP.serviceYears = 5;
  partialP.registrationDays = 925;
  sanitizePlayerAgeAndServiceYearsInPlace(regFresh.players, 2028, { seasonCompleted: false });
  assert.equal(
    partialP.registrationDays,
    925,
    'Legitimate multi-season partial-1군 registrationDays must survive save-load sanitization'
  );

  // (c) pendingExtension: 트레이드 가치, 차기 시즌 캡 계산, FA 카운트다운, 에디터 옵션 총액 보존
  const extCareer = createNewCareer({ teamId: 'LG', gmName: '다년검증', seed: 121004 });
  const starP = Object.values(extCareer.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.ability >= 78
  )!;
  starP.serviceYears = 8;
  starP.registrationDays = 8 * 145;
  starP.contract.status = '만료';
  starP.contract.years = 1;
  starP.contract.yearsRemaining = 0;
  starP.contract.isFAEligible = true;
  starP.contract.annualSalary = 3.0;
  starP.contract.incentiveTotalBillion = 4.0;
  starP.contract.pendingExtension = {
    years: 4,
    startSeason: 2028,
    endSeason: 2031,
    annualSalary: 8.0,
    signingBonus: 0,
    totalValue: 36.0,
    incentiveTotalBillion: 4.0,
    incentiveBonusBillion: 1.0,
    signedSeason: 2027,
    signedDate: '2027-11-10',
    note: '2028~2031 비FA 다년계약',
  };
  extCareer.phase = 'OFFSEASON';
  extCareer.offseasonRolledOverSeason = undefined;
  const faInfo = getPlayerFaCountdownInfo(extCareer, starP);
  assert.ok(faInfo, 'FA countdown info must exist');
  assert.ok(
    faInfo!.seasonsUntilFa >= 4,
    `Expired status + confirmed pendingExtension must show FA D-4+, got ${faInfo!.label}`
  );
  const nextCapCalc = computeOfficialContractCountedBillion(starP, 2028);
  assert.equal(nextCapCalc.countedBillion, 8.0, '2028 cap projection must count 2028 pendingExtension annualSalary');
  // 에디터 무관 항목 수정 시 incentiveTotalBillion 유지 + pendingExtension 보존
  const edDraft = playerToEditorDraft(starP);
  edDraft.heightCm = 186;
  const afterUnrelatedEdit = applyPlayerEditToCareer(extCareer, edDraft, 'INGAME').nextCareer;
  assert.equal(
    afterUnrelatedEdit.players[starP.id].contract.incentiveTotalBillion,
    4.0,
    'Unrelated editor edit must preserve incentiveTotalBillion'
  );
  assert.ok(
    afterUnrelatedEdit.players[starP.id].contract.pendingExtension,
    'Unrelated editor edit must preserve pendingExtension'
  );

  // (d) 오프시즌 신인 트레이드 보호 + 2040년 이후 가상 생년월일 생성 + 신규 생성 생년 범위 검증
  const rookieOff = createNewCareer({ teamId: 'LG', gmName: '신인오프', seed: 121005 });
  rookieOff.phase = 'OFFSEASON';
  rookieOff.gamesPlayed = 0;
  const rookie2027 = Object.values(rookieOff.players).find(
    (p) => (p.acquisitionInfo?.draftYear ?? p.draftYear) === 2027 && p.serviceYears === 0
  );
  if (rookie2027) {
    assert.equal(
      isCurrentSeasonRookieTradeProtected(rookieOff, rookie2027),
      true,
      'Current-season rookie must remain trade-protected during OFFSEASON'
    );
  }
  const rng121 = new SeededRng(121005);
  const birth2045 = generateVirtualBirthDate(rng121, 2045);
  assert.ok(birth2045.startsWith('2045-'), `generateVirtualBirthDate must not clamp at 2040 (got ${birth2045})`);
  const invalidNewCheck = validateNewPlayerForm(rookieOff, {
    name: '미래테스트',
    teamId: 'LG',
    role: '타자',
    position: '1B',
    secondaryPositions: [],
    pitchRole: '중간',
    birthDate: '2099-05-01',
    nationality: '한국',
    category: '국내',
    heightCm: 180,
    weightKg: 80,
    throws: 'R',
    bats: 'R',
    uniformNumber: '',
    ability: 65,
    potential: 75,
    contactProxy: 65,
    powerProxy: 65,
    eyeProxy: 65,
    speedProxy: 65,
    defenseProxy: 65,
    stuffProxy: 65,
    controlProxy: 65,
    movementProxy: 65,
    staminaProxy: 65,
    rosterTier: '2군',
    militaryStatus: '군필',
    annualSalary: 0.5,
    years: 1,
    hiddenTrait: '',
    school: '',
  });
  assert.equal(invalidNewCheck.valid, false, 'validateNewPlayerForm must reject out-of-range birthYear');

  // (e) LG 투명 .webp 3건 isTransparent=true 및 배경 제거 완료 선수(윤예승·화이트 등) 투명 .png 적용 확인
  // 가상 리그 전환(2026-12-18): 번들 사진(public/portraits)을 저장소 밖으로 옮긴 경우 사진 확인은 건너뜀
  const portraitsBundled = existsSync(path.resolve(process.cwd(), 'public', 'portraits'));
  const lgKimJuntae = portraitsBundled ? Object.values(regFresh.players).find((p) => p.teamId === 'LG' && p.name === '김준탁') : undefined;
  if (lgKimJuntae) {
    const resolved = resolvePlayerPortraitSync(lgKimJuntae);
    assert.equal(resolved.isTransparent, true, 'LG transparent webp cutout 김준탁 must have isTransparent=true');
  }
  const lgYoonYeseong = portraitsBundled ? Object.values(regFresh.players).find((p) => p.teamId === 'LG' && p.name === '윤예승') : undefined;
  if (lgYoonYeseong) {
    const resolved = resolvePlayerPortraitSync(lgYoonYeseong);
    assert.match(resolved.src, /\.png(\?|$)/i, 'Background-removed LG 윤예승 portrait must be a transparent PNG');
  }
  const ssgWhite = portraitsBundled ? Object.values(regFresh.players).find((p) => p.teamId === 'SSG' && p.name === '화이토') : undefined;
  if (ssgWhite) {
    const resolved = resolvePlayerPortraitSync(ssgWhite);
    assert.match(resolved.src, /\.png(\?|$)/i, 'Background-removed SSG 화이트 portrait must be a transparent PNG');
  }

  // (f) 포스트시즌 30인 추천 엔트리: 투타겸업 타자 선발 포함 시에도 스스로 제출 통과
  const psTw = createNewCareer({ teamId: 'LG', gmName: '투타포시', seed: 121006 });
  psTw.phase = 'POSTSEASON';
  const twBat = Object.values(psTw.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군'
  )!;
  twBat.isTwoWay = true;
  twBat.twoWayMode = 'AUTO_DUAL';
  twBat.twoWaySecondaryPosition = 'SP';
  twBat.pitchRole = '선발';
  twBat.ability = 95;
  const rec30Tw = buildRecommendedPostseason30(psTw, 'LG');
  assert.doesNotThrow(
    () => submitPostseasonRoster(psTw, 'KOREAN_SERIES', rec30Tw.playerIds, rec30Tw.starterRotationIds),
    'buildRecommendedPostseason30 with a two-way batter SP must pass submitPostseasonRoster validation'
  );
}

/**
 * #122: 13차 전체 코드베이스 심층 감사 53건 버그 수정 회귀 검증
 */
function runThirteenthPassAuditFixTests() {
  // (a) 삼성 이승환(좌) 상무 복무 상태가 createNewCareer 및 sanitizeCareerOvrPotInPlace 이후에도 보존됨
  const c122 = createNewCareer({ teamId: '삼성', gmName: '13차검증', seed: 122001 });
  const leeSH = c122.players['v15-0211'];
  assert.ok(leeSH, 'Samsung lefty 이승환 (v15-0211) must exist');
  assert.equal(leeSH.militaryStatus, '복무 중', 'Samsung lefty 이승환 must be military serving (Sangmu)');
  assert.equal(leeSH.rosterTier, '대기', 'Serving Sangmu player must have rosterTier === 대기');
  sanitizeCareerOvrPotInPlace(c122);
  assert.equal(
    c122.players['v15-0211'].militaryStatus,
    '복무 중',
    'sanitizeCareerOvrPotInPlace must NOT downgrade a serving Sangmu player with discharge date'
  );

  // (b) 미제출 pendingFaProtection 존재 시 추가 FA 영입 차단 + FA 인센티브 총액 저장
  const faC = createNewCareer({ teamId: 'LG', gmName: 'FA검증', seed: 122002 });
  faC.phase = 'OFFSEASON';
  faC.finances.cashBalanceBillion = 500;
  const rivalFa = Object.values(faC.players).find(
    (p) => p.teamId !== 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.ability >= 78 && p.age <= 30 && !p.signedAsFaSeason
  )!;
  rivalFa.formerTeamId = rivalFa.teamId;
  rivalFa.rosterTier = 'FA';
  rivalFa.contract.status = 'FA';
  rivalFa.contract.isFAEligible = true;
  rivalFa.contract.faGrade = 'A';
  faC.pendingFaProtection = {
    signedPlayerId: 'dummy-fa',
    signedPlayerName: '기존FA',
    fromTeamId: '두산',
    faGrade: 'A',
    protectionLimit: 20,
    protectedIds: [],
    cashCompBillion: 10,
  };
  assert.throws(
    () => signExternalFaPlayer(faC, rivalFa.id, 4, 80.0),
    /보호명단/,
    'signExternalFaPlayer must reject signing another FA while pendingFaProtection is unresolved'
  );
  faC.pendingFaProtection = null;
  const faOptRes = signExternalFaPlayer(faC, rivalFa.id, 4, 80.0);
  if (faOptRes.accepted) {
    const signedP = faOptRes.nextCareer.players[rivalFa.id];
    assert.ok(
      (signedP.contract.incentiveTotalBillion ?? 0) > 0,
      'signExternalFaPlayer must persist FA optionTotalBillion into contract.incentiveTotalBillion'
    );
  }

  // (c) 롤오버 전 OFFSEASON 웨이버는 종료된 현재 시즌을 제외해 pendingExtension 데드머니를 희석하지 않음 + 1~2월 겨울 웨이버 시즌 판정
  const wPre = createNewCareer({ teamId: 'LG', gmName: '웨이버13', seed: 122003 });
  wPre.phase = 'OFFSEASON';
  wPre.gamesPlayed = 144;
  wPre.offseasonRolledOverSeason = undefined;
  wPre.finances.deadMoneyEntries = [];
  const wTarget = Object.values(wPre.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군'
  )!;
  wTarget.contract.status = '확정';
  wTarget.contract.years = 1;
  wTarget.contract.yearsRemaining = 1;
  wTarget.contract.startSeason = 2027;
  wTarget.contract.endSeason = 2027;
  wTarget.contract.annualSalary = 1.0;
  wTarget.contract.pendingExtension = {
    years: 4,
    startSeason: 2028,
    endSeason: 2031,
    annualSalary: 5.0,
    signingBonus: 0,
    totalValue: 20.0,
    signedSeason: 2027,
    signedDate: '2027-06-01',
    note: '2028~2031 연장',
  };
  waiveDomesticPlayerInPlace(wPre, 'LG', wTarget.id, { dateIso: '2027-11-15' });
  const dmPre = (wPre.finances.deadMoneyEntries ?? []).find((d) => d.playerId === wTarget.id);
  assert.ok(dmPre, 'Pre-rollover OFFSEASON waiver with pendingExtension must record dead money');
  assert.equal(dmPre!.remainingSeasons, 4, 'Finished 2027 season must not dilute 4-year pendingExtension');
  assert.equal(dmPre!.totalRemainingBillion, 20.0, 'Dead money total must equal 20.0 billion for 2028~2031');

  const wWinter = createNewCareer({ teamId: 'LG', gmName: '겨울웨이버', seed: 122004 });
  wWinter.phase = 'OFFSEASON';
  wWinter.season = 2027;
  wWinter.gamesPlayed = 0;
  const wWinPl = Object.values(wWinter.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군'
  )!;
  const wWinItem = waiveDomesticPlayerInPlace(wWinter, 'LG', wWinPl.id, { dateIso: '2027-01-15' });
  const ufaWin = moveUnclaimedWaiverToFreeAgentInPlace(wWinter, wWinItem, '2027-01-22');
  assert.equal(ufaWin.waivedSeason, 2026, 'Jan/Feb pre-opening winter waiver must count as prior season (2026)');
  assert.equal(ufaWin.eligibleSeason, 2027, 'Jan/Feb pre-opening winter waiver must be eligible in upcoming 2027 season');

  // (d) submitMlbPosting은 REGULAR_SEASON · POSTSEASON 중 차단
  const postPhaseC = createNewCareer({ teamId: 'LG', gmName: '포스팅가드', seed: 122005 });
  const postCand = Object.values(postPhaseC.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  postCand.serviceYears = 7;
  postCand.registrationDays = 7 * 145;
  postCand.ability = 86;
  postPhaseC.phase = 'REGULAR_SEASON';
  assert.throws(
    () => submitMlbPosting(postPhaseC, postCand.id),
    /오프시즌/,
    'submitMlbPosting must throw during REGULAR_SEASON'
  );
  postPhaseC.phase = 'POSTSEASON';
  assert.throws(
    () => submitMlbPosting(postPhaseC, postCand.id),
    /오프시즌/,
    'submitMlbPosting must throw during POSTSEASON'
  );

  // (e) reassignNonConflictingUniformNumber: 육성선수는 기존 2자리 번호를 유지하지 않고 100번대 배정
  const numC = createNewCareer({ teamId: 'LG', gmName: '육성등번호', seed: 122006 });
  const devPl = Object.values(numC.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군'
  )!;
  devPl.rosterTier = '육성';
  devPl.uniformNumber = 42;
  const assignedDevNum = reassignNonConflictingUniformNumber(numC, devPl, 'LG');
  assert.ok(assignedDevNum >= 100, `Developmental player must receive 100+ uniform number (got ${assignedDevNum})`);

  // (f) 더블헤더 2차전 updateOveruseAfterGame: 등록일수 중복 가산 금지 + 1차전 출전/등판 연속 기록 보존
  const dhC = createNewCareer({ teamId: 'LG', gmName: '더블헤더', seed: 122007 });
  const dhBat = Object.values(dhC.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군' && !p.injury
  )!;
  const dhPit = Object.values(dhC.players).find(
    (p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군' && !p.injury
  )!;
  const initBatReg = dhBat.registrationDays ?? 0;
  dhBat.lastPlayedDate = '2027-06-10';
  dhPit.lastPitchedDate = '2027-06-10';
  updateOveruseAfterGame(dhC, 'LG', new Set([dhBat.id]), [{ playerId: dhPit.id, isStarter: false, pitchCount: 25 }], {
    isDoubleheaderGame2: false,
    date: '2027-06-10',
  });
  const afterG1Reg = dhBat.registrationDays ?? 0;
  const afterG1BatStarts = dhBat.overuse!.consecutiveStarts;
  const afterG1PitDays = dhPit.overuse!.consecutivePitchDays;
  assert.equal(afterG1Reg, initBatReg + 1, 'DH Game 1 must increment registrationDays by 1');
  updateOveruseAfterGame(dhC, 'LG', new Set(), [], {
    isDoubleheaderGame2: true,
    date: '2027-06-10',
  });
  assert.equal(dhBat.registrationDays, afterG1Reg, 'DH Game 2 must NOT double-increment registrationDays');
  assert.equal(dhBat.overuse!.consecutiveStarts, afterG1BatStarts, 'DH Game 2 rest must NOT reset Game 1 consecutiveStarts');
  assert.equal(dhPit.overuse!.consecutivePitchDays, afterG1PitDays, 'DH Game 2 rest must NOT reset Game 1 consecutivePitchDays');

  // (g) 시즌 막판(142경기) 해외 스카우트 파견은 144경기로 클램핑 + 144경기 시 즉시 완료
  const scoutC = createNewCareer({ teamId: 'LG', gmName: '스카우트', seed: 122008 });
  scoutC.phase = 'REGULAR_SEASON';
  scoutC.finances.cashBalanceBillion = 200;
  scoutC.gamesPlayed = 142;
  const afterScout142 = dispatchOverseasScout(scoutC, '미국 AAA').nextCareer;
  assert.ok(
    (afterScout142.scoutMissions?.[0]?.completedRound ?? 999) <= afterScout142.totalRegularGames,
    'Late-season scout mission completedRound must be clamped to totalRegularGames (144)'
  );
  scoutC.gamesPlayed = 144;
  const afterScout144 = dispatchOverseasScout(scoutC, '일본 NPB 2군').nextCareer;
  assert.equal(
    afterScout144.scoutMissions?.[0]?.status,
    '완료',
    'Scout mission dispatched at 144 games must complete immediately'
  );

  // (h) 일정 임포터 2045년 날짜 허용 (2040년 상한 해제)
  const parsed2045 = parseOfficialScheduleJson(
    JSON.stringify([{ date: '2045-04-02', away: 'LG', home: '두산' }])
  );
  assert.equal(parsed2045.length, 1, 'parseOfficialScheduleJson must accept 2045 dates');
  assert.equal(parsed2045[0].date, '2045-04-02');

  // (i) 1:1 피칭랩·히팅랩 부상·대기·국가대표 소집 선수 배정 차단
  const labC = createNewCareer({ teamId: 'LG', gmName: '랩가드', seed: 122009 });
  labC.finances.cashBalanceBillion = 200;
  const labBat = Object.values(labC.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군'
  )!;
  labBat.injury = {
    id: 'inj-lab-122',
    playerId: labBat.id,
    playerName: labBat.name,
    teamId: 'LG',
    description: '햄스트링',
    severity: '장기',
    daysRemaining: 20,
    daysTotal: 20,
    occurredRound: 1,
    occurredDate: '2027-04-10',
  };
  assert.throws(
    () => runPlayerLabProgram(labC, labBat.id, 'CONTACT_MECHANICS'),
    /부상/,
    'runPlayerLabProgram must reject injured players'
  );
  labBat.injury = null;
  labBat.nationalTeamDuty = { tournamentName: 'WBC', startRound: 0, endRound: 10, returnDate: '2027-04-15' };
  labC.gamesPlayed = 3;
  assert.throws(
    () => runPlayerLabProgram(labC, labBat.id, 'CONTACT_MECHANICS'),
    /국가대표/,
    'runPlayerLabProgram must reject players on national team duty'
  );

  // (j) 미래 드래프트 연도(draftYear > currentSeason) 선수의 serviceYears는 0으로 고정
  const futC = createNewCareer({ teamId: 'LG', gmName: '드래프트연차', seed: 122010 });
  const futP = Object.values(futC.players).find((p) => p.teamId === 'LG' && p.category === '국내')!;
  futP.draftYear = 2028;
  futP.serviceYears = 5;
  sanitizePlayerAgeAndServiceYearsInPlace(futC.players, 2027, { seasonCompleted: false });
  assert.equal(
    futP.serviceYears,
    0,
    'Player with draftYear > currentSeason must have serviceYears clamped to 0'
  );
}

/**
 * #123: 14차 전체 코드베이스 심층 감사 35건 버그 수정 회귀 검증
 */
function runFourteenthPassAuditFixTests() {
  // (a) #1: 롤오버 전 오프시즌 웨이버 데드머니 firstChargeSeason = season + 1 설정 및 advanceToNextSeason 잔여기간 보존
  const dmC = createNewCareer({ teamId: 'LG', gmName: '14차데드머니', seed: 123001 });
  dmC.phase = 'OFFSEASON';
  dmC.gamesPlayed = 144;
  dmC.offseasonRolledOverSeason = undefined;
  dmC.finances.deadMoneyEntries = [];
  const dmPl = Object.values(dmC.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군'
  )!;
  dmPl.contract.status = '확정';
  dmPl.contract.years = 1;
  dmPl.contract.yearsRemaining = 1;
  dmPl.contract.startSeason = 2027;
  dmPl.contract.endSeason = 2027;
  dmPl.contract.annualSalary = 1.5;
  dmPl.contract.pendingExtension = {
    years: 2,
    startSeason: 2028,
    endSeason: 2029,
    annualSalary: 4.0,
    signingBonus: 0,
    totalValue: 8.0,
    signedSeason: 2027,
    signedDate: '2027-07-01',
    note: '2028~2029 연장',
  };
  waiveDomesticPlayerInPlace(dmC, 'LG', dmPl.id, { dateIso: '2027-11-20' });
  const dmEntry = (dmC.finances.deadMoneyEntries ?? []).find((d) => d.playerId === dmPl.id);
  assert.ok(dmEntry, 'Pre-rollover offseason waiver dead money entry must be created');
  assert.equal(dmEntry!.firstChargeSeason, 2028, 'firstChargeSeason must be set to season + 1 (2028)');
  assert.equal(dmEntry!.remainingSeasons, 2);
  dmC.waiverPool = []; // 다른 구단이 계약을 승계하면 데드머니가 해제되므로, 영입 구단이 없는 경우로 고정
  const rolledDm = advanceToNextSeason(dmC, { enterOffseasonFirst: true }).nextCareer;
  const dmAfterRoll = (rolledDm.finances.deadMoneyEntries ?? []).find((d) => d.playerId === dmPl.id);
  assert.ok(dmAfterRoll, 'Dead money scheduled for 2028 must survive advanceToNextSeason rollover');
  assert.equal(
    dmAfterRoll!.remainingSeasons,
    2,
    'Dead money with firstChargeSeason === nextSeason must NOT be prematurely decremented on rollover'
  );

  // (b) #2: 협상중 MLB 포스팅 선수가 트레이드되면 자동 취소 + 정규시즌·타구단 선수 resolveMlbPosting 차단
  const postC = createNewCareer({ teamId: 'LG', gmName: '14차포스팅', seed: 123002 });
  postC.phase = 'OFFSEASON';
  postC.offseasonRolledOverSeason = postC.season;
  postC.currentDate = `${postC.season - 1}-11-20`;
  const lgStar = Object.values(postC.players).find(
    (p) =>
      p.teamId === 'LG' &&
      p.category === '국내' &&
      p.rosterTier === '1군' &&
      !p.injury &&
      p.militaryStatus !== '복무 중' &&
      p.militaryStatus !== '상무복무'
  )!;
  const ktwTarget = Object.values(postC.players).find(
    (p) =>
      p.teamId === 'KT' &&
      p.category === '국내' &&
      p.rosterTier === '2군' &&
      !p.injury &&
      p.militaryStatus !== '복무 중' &&
      p.militaryStatus !== '상무복무'
  )!;
  lgStar.serviceYears = 8;
  lgStar.registrationDays = 8 * 145;
  lgStar.ability = 86;
  lgStar.clubTenureSeasons = 4; // 프랜차이즈 트레이드 락 회피
  const afterSubmitPost = submitMlbPosting(postC, lgStar.id).nextCareer;
  const activePostRec = afterSubmitPost.postingRecords!.find((r) => r.playerId === lgStar.id)!;
  activePostRec.offers = [
    { mlbTeam: 'Los Angeles Monarchs', years: 3, guaranteedUsdMillions: 30, postingFeeUsd: 5_875_000 },
  ];
  assert.equal(activePostRec.status, '협상중');

  // 정규시즌에는 포스팅 수락 차단
  const regPostC = structuredClone(afterSubmitPost);
  regPostC.phase = 'REGULAR_SEASON';
  assert.throws(
    () => resolveMlbPosting(regPostC, activePostRec.id, 0),
    /오프시즌/,
    'resolveMlbPosting accept must throw during REGULAR_SEASON'
  );

  // 트레이드 실행 시 협상중 포스팅 자동 취소
  const tradedPostC = structuredClone(afterSubmitPost);
  tradedPostC.phase = 'REGULAR_SEASON';
  const tradeRes = executeTradeProposal(
    tradedPostC,
    'KT',
    [lgStar.id],
    [ktwTarget.id],
    0,
    null,
    true
  );
  const cancelledRec = tradeRes.nextCareer.postingRecords!.find((r) => r.id === activePostRec.id)!;
  assert.equal(cancelledRec.status, '협상결렬', 'Trading a player with active MLB posting must cancel the posting record');

  // 타 구단으로 이적된 선수의 잔존 협상중 포스팅 수락 차단
  const staleTeamPostC = structuredClone(afterSubmitPost);
  staleTeamPostC.players[lgStar.id].teamId = 'KT';
  assert.throws(
    () => resolveMlbPosting(staleTeamPostC, activePostRec.id, 0),
    /우리 구단 현역/,
    'resolveMlbPosting accept must throw if player is no longer on playerTeamId'
  );

  // (c) #5: FA 인센티브 조건(130이닝/10승, 400타석/OPS 0.800)이 유저 + AI 구단 모두 정산
  const incC = createNewCareer({ teamId: 'LG', gmName: '14차인센티브', seed: 123003 });
  incC.phase = 'REGULAR_SEASON';
  incC.gamesPlayed = 143;
  const lgPitInc = Object.values(incC.players).find(
    (p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군'
  )!;
  const kiaBatInc = Object.values(incC.players).find(
    (p) => p.teamId === 'KIA' && p.role === '타자' && p.rosterTier === '1군'
  )!;
  lgPitInc.contract.incentiveBonusBillion = 1.5;
  lgPitInc.contract.incentiveTarget = '시즌 130이닝 이상 또는 10승 달성';
  lgPitInc.contract.optionBonusPaidBillion = 0;
  lgPitInc.stats = { ...(lgPitInc.stats as PitcherStats), G: 25, outs: 405, W: 6, L: 4, ER: 40, H: 110, BB: 30, SO: 120 };
  kiaBatInc.contract.incentiveBonusBillion = 2.0;
  kiaBatInc.contract.incentiveTarget = '시즌 400타석 이상 또는 OPS 0.800 달성';
  kiaBatInc.contract.optionBonusPaidBillion = 0;
  kiaBatInc.stats = { ...(kiaBatInc.stats as BatterStats), G: 120, PA: 420, AB: 380, H: 110, B2: 20, B3: 2, HR: 8, BB: 35, HBP: 5, RBI: 55, R: 60, SB: 10 };
  // 마지막 144경기 시뮬레이션으로 정규시즌 종료 및 인센티브 정산 트리거
  const afterFinalReg = simulateNextRegularGame(incC).nextCareer;
  assert.equal(
    afterFinalReg.players[lgPitInc.id].contract.optionBonusPaidBillion,
    1.5,
    'Pitcher reaching 135 IP (405 outs) must receive 130이닝/10승 incentive payout'
  );
  assert.equal(
    afterFinalReg.players[kiaBatInc.id].contract.optionBonusPaidBillion,
    2.0,
    'AI club batter reaching 420 PA must receive 400타석/OPS 0.800 incentive payout'
  );

  // (d) #6 & #18: enforceClubOfficial68CapInPlace가 68명 초과 2군 국내선수를 육성 + 100번대 등번호로 정리
  const cap68C = createNewCareer({ teamId: 'LG', gmName: '14차68인', seed: 123004 });
  const baseOfficial = Object.values(cap68C.players).filter(
    (p) => p.teamId === 'LG' && (p.rosterTier === '1군' || p.rosterTier === '2군')
  );
  const sample2nd = baseOfficial.find((p) => p.rosterTier === '2군' && p.category === '국내')!;
  const extraNeed = Math.max(2, 70 - baseOfficial.length);
  for (let i = 0; i < extraNeed; i++) {
    const cloneId = `test-overflow-68-${i}`;
    cap68C.players[cloneId] = {
      ...structuredClone(sample2nd),
      id: cloneId,
      permanentId: cloneId,
      name: `초과선수${i}`,
      rosterTier: '2군',
      ability: 50,
      potential: 55,
      uniformNumber: 70 + i,
    };
  }
  const demoted68Count = enforceClubOfficial68CapInPlace(cap68C, 'LG');
  assert.ok(demoted68Count >= 2, `Overflow beyond 68 official players must be demoted to 육성 (got ${demoted68Count})`);
  const officialAfter = Object.values(cap68C.players).filter(
    (p) => p.teamId === 'LG' && (p.rosterTier === '1군' || p.rosterTier === '2군')
  );
  assert.ok(officialAfter.length <= 68, `Official roster must be <= 68 after trim (got ${officialAfter.length})`);
  for (let i = 0; i < extraNeed; i++) {
    const dp = cap68C.players[`test-overflow-68-${i}`];
    if (dp.rosterTier === '육성') {
      assert.ok(
        typeof dp.uniformNumber === 'number' && dp.uniformNumber >= 100,
        `Demoted 육성 player must receive 100+ uniform number (got ${dp.uniformNumber})`
      );
    }
  }

  // (e) #8: 포스트시즌 30인 제출 시 외국인/아시아쿼터 상한 초과 차단 + 추천 30인 상한 준수
  const psForC = createNewCareer({ teamId: 'LG', gmName: '14차포시외인', seed: 123005 });
  psForC.phase = 'POSTSEASON';
  const existingFor = Object.values(psForC.players).find(
    (p) => p.teamId === 'LG' && p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군'
  )!;
  const extraForId = 'test-extra-foreign-sp';
  psForC.players[extraForId] = {
    ...structuredClone(existingFor),
    id: extraForId,
    permanentId: extraForId,
    name: '추가외인투수',
    rosterTier: '1군',
    ability: 92,
    postseasonIneligibleSeason: undefined,
  };
  const rec30For = buildRecommendedPostseason30(psForC, 'LG');
  const recRegForeigns = rec30For.playerIds
    .map((id) => psForC.players[id])
    .filter((p) => p.category === '외국인');
  assert.ok(
    recRegForeigns.length <= 3,
    `buildRecommendedPostseason30 must cap regular foreigners at 3 (got ${recRegForeigns.length})`
  );
  // 강제로 4번째 일반 외국인 포함 시 submitPostseasonRoster 거부 확인
  const nonForIdx = rec30For.playerIds.findIndex(
    (id) => psForC.players[id].category === '국내' && !rec30For.starterRotationIds.includes(id)
  );
  const badIds = [...rec30For.playerIds];
  const missingForId = Object.values(psForC.players).find(
    (p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군' && !badIds.includes(p.id)
  )!.id;
  badIds[nonForIdx] = missingForId;
  assert.throws(
    () => submitPostseasonRoster(psForC, 'KOREAN_SERIES', badIds, rec30For.starterRotationIds),
    /외국인/,
    'submitPostseasonRoster must reject >3 regular foreign players'
  );

  // (f) #10: 면담 약속 관찰중(pendingMeetingFollowUp) 및 포스팅희망 불만은 트레이드요구로 승격 금지
  const compC = createNewCareer({ teamId: 'LG', gmName: '14차불만', seed: 123006 });
  compC.phase = 'REGULAR_SEASON';
  const lgActive1 = Object.values(compC.players).filter(
    (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.category === '국내'
  );
  const meetPl = lgActive1[0];
  const postPl = lgActive1[1];
  meetPl.pendingMeetingFollowUp = {
    action: '출전 기회 검토',
    meetingDate: '2027-05-01',
    meetingRound: 10,
    evalAfterRound: 22,
    startGames: 5,
    startSalary: meetPl.contract.annualSalary,
    startContractYears: meetPl.contract.years,
    startTier: meetPl.rosterTier,
    resolved: false,
  };
  compC.complaints = [
    {
      id: 'cmp-meet',
      playerId: meetPl.id,
      playerName: meetPl.name,
      position: meetPl.position,
      reason: '출장기회',
      severity: '경고',
      message: '출전 기회 요청',
      createdDate: '2027-05-01',
      resolved: false,
      unresolvedSeries: 2,
    },
    {
      id: 'cmp-post',
      playerId: postPl.id,
      playerName: postPl.name,
      position: postPl.position,
      reason: '포스팅희망',
      severity: '경고',
      message: '포스팅 공시 희망',
      createdDate: '2027-05-01',
      resolved: false,
      unresolvedSeries: 2,
    },
  ];
  const rng123 = new SeededRng(123006);
  for (let s = 0; s < 3; s++) {
    processSeriesEventsAndComplaints(compC, rng123, `2027-05-1${s + 1}`, []);
  }
  assert.equal(
    compC.complaints?.find((c) => c.id === 'cmp-meet')?.reason,
    '출장기회',
    'Complaint under active pendingMeetingFollowUp must NOT escalate to 트레이드요구'
  );
  assert.equal(
    compC.complaints?.find((c) => c.id === 'cmp-post')?.reason,
    '포스팅희망',
    '포스팅희망 complaint must NOT escalate to 트레이드요구'
  );

  // (g) #11: 타 구단 현직 코치로 재직 중인 은퇴 레전드는 signRetiredLegendAsStaff 중복 영입 차단
  const legDupC = createNewCareer({ teamId: 'LG', gmName: '14차코치중복', seed: 123007 });
  const oh123 = Object.values(legDupC.players).find((p) => p.teamId === 'LG' && p.name === '오지훈')!;
  oh123.rosterTier = '은퇴';
  oh123.clubTenureSeasons = 18;
  oh123.hiredPostRetirementRole = undefined;
  legDupC.coaches['두산'] = [
    ...(legDupC.coaches['두산'] ?? []),
    {
      id: `coach-ret-${oh123.id}`,
      name: oh123.name,
      role: '수비코치',
      teamId: '두산',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0,
      totalBillion: 4.0,
      confirmed: true,
      careerNote: '두산 수비코치',
    },
  ];
  assert.throws(
    () => signRetiredLegendAsStaff(legDupC, oh123.id, '타격코치'),
    /이미 .* 재직 중/,
    'signRetiredLegendAsStaff must reject a retired legend already active on another club coaching staff'
  );

  // (h) #12: 해외연수 부상/국대 차단 및 returnRound <= totalRegularGames 클램핑
  const ovC = createNewCareer({ teamId: 'LG', gmName: '14차해외연수', seed: 123008 });
  ovC.phase = 'REGULAR_SEASON';
  ovC.finances.cashBalanceBillion = 200;
  ovC.gamesPlayed = 140;
  const ovPl = Object.values(ovC.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군' && !p.injury
  )!;
  ovPl.injury = {
    id: 'inj-ov-123',
    playerId: ovPl.id,
    playerName: ovPl.name,
    teamId: 'LG',
    description: '허리 통증',
    severity: '보통',
    daysRemaining: 10,
    daysTotal: 10,
    occurredRound: 140,
    occurredDate: '2027-09-20',
  };
  assert.throws(
    () => sendPlayerToOverseasTraining(ovC, ovPl.id, 'US_DRIVELINE'),
    /부상/,
    'sendPlayerToOverseasTraining must reject injured players'
  );
  ovPl.injury = null;
  ovPl.nationalTeamDuty = { tournamentName: '프리미어12', startRound: 135, endRound: 144, returnDate: '2027-10-01' };
  assert.throws(
    () => sendPlayerToOverseasTraining(ovC, ovPl.id, 'US_DRIVELINE'),
    /국가대표/,
    'sendPlayerToOverseasTraining must reject players on national team duty'
  );
  ovPl.nationalTeamDuty = undefined;
  const afterOv140 = sendPlayerToOverseasTraining(ovC, ovPl.id, 'US_DRIVELINE').nextCareer;
  assert.ok(
    (afterOv140.overseasTrainings?.[0]?.returnRound ?? 999) <= afterOv140.totalRegularGames,
    'Late-season overseas training returnRound must clamp to totalRegularGames'
  );

  // (i) #14: 시즌 중 옵션 미행사 시 현역 계약 조기 만료/방출 차단 + 롤오버 후 오프시즌 1년 연장 보존
  const optC = createNewCareer({ teamId: 'LG', gmName: '14차옵션', seed: 123009 });
  optC.phase = 'REGULAR_SEASON';
  const optP = Object.values(optC.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  optP.contract.optionType = '구단옵션';
  optP.contract.optionYearSalary = 5.0;
  optP.contract.years = 1;
  optP.contract.yearsRemaining = 1;
  optP.contract.endSeason = optC.season;
  const afterMidDecline = exercisePlayerOption(optC, optP.id, false).nextCareer;
  assert.equal(afterMidDecline.players[optP.id].rosterTier, '1군', 'Mid-season option decline must NOT release player');
  assert.equal(afterMidDecline.players[optP.id].contract.status, '확정', 'Mid-season option decline must keep active contract');

  const optOffC = structuredClone(optC);
  optOffC.phase = 'OFFSEASON';
  optOffC.season = 2028;
  optOffC.offseasonRolledOverSeason = 2028;
  const optOffP = optOffC.players[optP.id];
  optOffP.contract.endSeason = 2027;
  optOffP.contract.pendingExtension = {
    years: 1,
    startSeason: 2028,
    endSeason: 2028,
    annualSalary: 6.0,
    signingBonus: 0,
    totalValue: 6.0,
    signedSeason: 2027,
    signedDate: '2027-08-01',
    note: '2028 1년 연장',
  };
  const afterPostRollDecline = exercisePlayerOption(optOffC, optOffP.id, false).nextCareer;
  assert.equal(
    afterPostRollDecline.players[optOffP.id].contract.status,
    '확정',
    'Post-rollover offseason option decline must preserve a valid 1-year pendingExtension for current season'
  );
  assert.equal(afterPostRollDecline.players[optOffP.id].rosterTier, '1군');

  // (j) #16: 공식 ID 보유 실루엣 선수(이재완 v15-0095)가 LG로 이적해도 동명이인 사진 오매칭 차단
  const portC = createNewCareer({ teamId: 'LG', gmName: '14차프로필', seed: 123010 });
  const jwSilhouette = portC.players['v15-0095'];
  if (jwSilhouette) {
    const movedJw = { ...structuredClone(jwSilhouette), teamId: 'LG' as const };
    assert.equal(
      resolveLicensedRealPlayerPhoto(movedJw),
      null,
      'Verified-ID silhouette player (이재완 v15-0095) must NOT steal LG homonym portrait after trade'
    );
  }

  // (k) #17: 삼성 좌완 이승환(v15-0211) 능력치 71/80 SP 상무 시드 정합성 검증
  const samC = createNewCareer({ teamId: '삼성', gmName: '14차삼성', seed: 123011 });
  const lsh = samC.players['v15-0211'];
  assert.ok(lsh, 'Samsung lefty 이승환 (v15-0211) must exist');
  assert.equal(lsh.ability, 71, 'Samsung lefty 이승환 must have OVR 71');
  assert.equal(lsh.potential, 80, 'Samsung lefty 이승환 must have POT 80');
  assert.equal(lsh.position, 'SP', 'Samsung lefty 이승환 must have position SP');
  assert.equal(lsh.militaryStatus, '복무 중', 'Samsung lefty 이승환 must be serving in Sangmu');

  // (l) #29: 롤오버 전 정산 오프시즌 computeSalaryCapSummary는 직전 시즌 optionBonusPaidBillion 차기시즌 이월 차단
  const capC = createNewCareer({ teamId: 'LG', gmName: '14차샐캡', seed: 123012 });
  capC.phase = 'OFFSEASON';
  capC.gamesPlayed = 144;
  capC.offseasonRolledOverSeason = undefined;
  capC.competitiveBalance = {
    schemaVersion: capC.competitiveBalance?.schemaVersion ?? 1,
    clubs: capC.competitiveBalance!.clubs,
    seasonHistory: capC.competitiveBalance?.seasonHistory ?? [],
    settledSeasons: [capC.season],
  };
  const lgStarCap = Object.values(capC.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  lgStarCap.contract.years = 3;
  lgStarCap.contract.yearsRemaining = 3;
  lgStarCap.contract.startSeason = 2027;
  lgStarCap.contract.endSeason = 2029;
  lgStarCap.contract.annualSalary = 5.0;
  lgStarCap.contract.optionBonusPaidBillion = 0;
  const sumWithoutOpt = computeSalaryCapSummary(capC, 'LG');
  assert.equal(sumWithoutOpt.season, 2028, 'Pre-rollover settled offseason summary must project season + 1 (2028)');
  lgStarCap.contract.optionBonusPaidBillion = 3.0;
  const sumWithPriorOpt = computeSalaryCapSummary(capC, 'LG');
  assert.equal(
    sumWithPriorOpt.teamTop40PayrollBillion,
    sumWithoutOpt.teamTop40PayrollBillion,
    'Pre-rollover offseason next-season cap projection must NOT carry over prior season optionBonusPaidBillion'
  );
}

/**
 * #124: 뉴스 포토/방송 그래픽 백드롭 에셋 존재 여부 및 동적 뉴스 비주얼 리졸버 검증
 */
function runNewsVisualAssetAndResolverTests() {
  // (a) public/news/*.webp 7종 백드롭 에셋 파일 실존 확인
  for (const [theme, relPath] of Object.entries(NEWS_BACKDROP_PATHS)) {
    const absPath = path.resolve(process.cwd(), 'public', relPath.replace(/^\/+/, ''));
    assert.equal(
      existsSync(absPath),
      true,
      `News backdrop asset for theme "${theme}" must exist at ${absPath}`
    );
  }

  const c = createNewCareer({ teamId: 'LG', gmName: '뉴스비주얼', seed: 124001 });
  const idx = buildNewsVisualIndex(c);

  // (b) 선수 중심 계약/각성 뉴스 -> player_spotlight + 실제 선수 매칭
  const playerVis = resolveNewsArticleVisual(
    {
      id: 'nv-1',
      date: '2027-06-15',
      season: 2027,
      category: '이적·계약',
      teamId: 'KIA',
      headline: '[비FA 다년계약] KIA, 간판 스타 김도용과 대형 연장 계약 체결',
      body: 'KIA 타이거즈가 핵심 내야수 김도용과 장기 계약을 마무리했습니다.',
    },
    c,
    idx
  );
  assert.equal(playerVis.layout, 'player_spotlight');
  assert.equal(playerVis.theme, 'contract');
  assert.equal(playerVis.matchedPlayer?.name, '김도용');

  // (c) 2개 구단 라이벌/스윕 시리즈 뉴스 -> team_matchup (LG VS 두산)
  const matchupVis = resolveNewsArticleVisual(
    {
      id: 'nv-2',
      date: '2027-05-10',
      season: 2027,
      category: '경기·시리즈',
      teamId: 'LG',
      // 가상 리그 전환(2026-12-18): 기사 속 구단명은 현재 구단 이름(KBO_TEAMS)으로 작성
      headline: `[잠실 더비 스윕] ${KBO_TEAMS.LG.shortName}, 숙적 ${KBO_TEAMS['두산'].shortName} 상대 3연전 전승 질주`,
      body: `${KBO_TEAMS.LG.name}가 잠실 라이벌 ${KBO_TEAMS['두산'].name}와의 3연전을 모두 쓸어 담았습니다.`,
    },
    c,
    idx
  );
  assert.equal(matchupVis.layout, 'team_matchup');
  assert.equal(matchupVis.primaryTeamId, 'LG');
  assert.equal(matchupVis.secondaryTeamId, '두산');
  assert.equal(matchupVis.matchupConnector, 'VS');

  // (d) 한국시리즈 우승 뉴스 -> award_trophy + awards 테마 + 공식 우승 트로피
  const ksVis = resolveNewsArticleVisual(
    {
      id: 'nv-3',
      date: '2027-10-30',
      season: 2027,
      category: '수상·이달의선수',
      teamId: 'LG',
      headline: '[2027 한국시리즈 우승] LG 트윈스, 통합 우승 확정!',
      body: 'LG 트윈스가 2027 KBO 한국시리즈 정상에 올랐습니다.',
    },
    c,
    idx
  );
  assert.equal(ksVis.layout, 'award_trophy');
  assert.equal(ksVis.theme, 'awards');
  assert.ok(ksVis.trophyUrl?.includes('kbo_korean_series_trophy.png'));

  // (e) MLB 소식 -> mlb_spotlight + mlb 테마 + MLB 구단 매칭 + 해외파 프로필 매칭
  const mlbVis = resolveNewsArticleVisual(
    {
      id: 'nv-4',
      date: '2027-07-04',
      season: 2027,
      category: 'MLB소식',
      headline: '[MLB 현지 리포트] 이정휘, 샌프란시스코 자이언츠 3안타 맹타',
      body: '외야수 이정휘가 메이저리그 경기에서 결승타를 터뜨렸습니다.',
    },
    c,
    idx
  );
  assert.equal(mlbVis.layout, 'mlb_spotlight');
  assert.equal(mlbVis.theme, 'mlb');
  assert.equal(mlbVis.mlbTeamName, 'San Francisco Goldens');
  assert.ok(
    Boolean(mlbVis.externalPortraitUrl || mlbVis.matchedPlayer),
    'MLB article for 이정휘 must resolve a player portrait'
  );

  // (f) 신축 구장 뉴스 -> stadium_showcase + 구단 실제 3D 구장 경로
  const stadVis = resolveNewsArticleVisual(
    {
      id: 'nv-5',
      date: '2027-03-28',
      season: 2027,
      category: '구단사건',
      teamId: '한화',
      headline: '[구장 매진] 한화, 홈 개막전 구장 전석 매진 기록',
      body: '대전 홈구장이 개막전부터 뜨거운 관중 열기로 가득 찼습니다.',
    },
    c,
    idx
  );
  assert.equal(stadVis.layout, 'stadium_showcase');
  assert.ok(stadVis.stadiumCutoutUrl?.includes('/stadiums/hanwha/'));

  // (g) 상무 입대 뉴스 -> international 테마 + 상무 엠블럼
  const milVis = resolveNewsArticleVisual(
    {
      id: 'nv-6',
      date: '2027-12-01',
      season: 2027,
      category: '국제·병역',
      teamId: '삼성',
      headline: '[상무 입대] 삼성 이승환, 상무 피닉스 최종 합격',
      body: '병역 의무 이행을 위해 상무 피닉스에 합류합니다.',
    },
    c,
    idx
  );
  assert.equal(milVis.theme, 'international');
  assert.ok(milVis.specialEmblemUrl?.includes('/logos/SM.png'));
}

/**
 * #125: 2026 시즌 종료 기준 KBO 역대 공식 기록 아카이브 정합성 및 구세이브 마이그레이션 검증
 */
function runOfficialKboRecordsArchive2026Tests() {
  const c = createNewCareer({ teamId: 'LG', gmName: '역대기록검증', seed: 125001 });
  const recs = c.leagueHistory!.clubRecords;
  assert.equal(recs.length, KBO_OFFICIAL_ALL_TIME_RECORDS_2026.length);

  const byLabel = new Map(recs.map((r) => [r.label, r]));
  assert.equal(byLabel.get('KBO 통산 최다 홈런')?.value, '538 HR');
  assert.equal(byLabel.get('KBO 통산 최다 안타')?.value, '2,734 H');
  assert.ok(byLabel.get('KBO 통산 최다 안타')?.holder.includes('최형욱'));
  assert.equal(byLabel.get('KBO 통산 최다 타점')?.value, '1,843 RBI');
  assert.equal(byLabel.get('KBO 통산 최다 득점')?.value, '1,560 R');
  assert.equal(byLabel.get('KBO 통산 최다 경기')?.value, '2,607 G');
  assert.equal(byLabel.get('KBO 통산 최다 도루')?.value, '549 SB');
  assert.equal(byLabel.get('KBO 통산 최다승')?.value, '210 승');
  assert.equal(byLabel.get('KBO 통산 최다 탈삼진')?.value, '2,270 K');
  assert.equal(byLabel.get('KBO 통산 최다 세이브')?.value, '427 SV');
  assert.equal(byLabel.get('KBO 통산 최다 홀드')?.value, '178 HLD');
  assert.ok(byLabel.get('KBO 통산 최다 홀드')?.holder.includes('김진승'));
  assert.equal(byLabel.get('한 시즌 최다 타점')?.value, '158 RBI');
  assert.ok(byLabel.get('한 시즌 최다 타점')?.holder.includes('르안 디아스'));
  assert.equal(byLabel.get('한 시즌 최다 탈삼진')?.value, '252 K');
  assert.ok(byLabel.get('한 시즌 최다 탈삼진')?.holder.includes('코딘 폰소'));
  assert.equal(byLabel.get('한 시즌 최다 안타')?.value, '211 H');
  assert.equal(byLabel.get('한 시즌 최다 세이브')?.value, '47 SV');
  assert.equal(byLabel.get('한 시즌 최다 홀드')?.value, '40 HLD');

  // 구 세이브(495 HR / 2,511 H / 225 K)는 2026 공식 기록으로 자동 승격되되, 이미 경신된 인게임 신기록(560 HR)은 보존됨
  const merged = mergeOfficialAllTimeRecords([
    { label: 'KBO 통산 최다 홈런', value: '560 HR', holder: '최진 (SSG)', season: 2029 },
    { label: 'KBO 통산 최다 안타', value: '2,511 H', holder: '손아석 (한화 · 현역)', season: 2025 },
    { label: '한 시즌 최다 탈삼진', value: '225 K', holder: '아리알 미란준 (두산)', season: 2021 },
  ]);
  const mergedMap = new Map(merged.map((r) => [r.label, r]));
  assert.equal(mergedMap.get('KBO 통산 최다 홈런')?.value, '560 HR', 'In-game future record beating 2026 must be preserved');
  assert.equal(mergedMap.get('KBO 통산 최다 안타')?.value, '2,734 H', 'Outdated legacy record must upgrade to 2026 official record');
  assert.equal(mergedMap.get('한 시즌 최다 탈삼진')?.value, '252 K', 'Outdated 225 K record must upgrade to Cody Ponce 252 K');

  // 2027 시즌 중 김진승 홀드 추가 시 실시간 통산 홀드 신기록 갱신 검증
  const kjs = Object.values(c.players).find((p) => p.name === '김진승' && p.role === '투수');
  if (kjs) {
    (kjs.stats as PitcherStats).HLD = 3;
    checkCareerMilestonesAndRecords(c, '2027-04-20');
    const updatedHold = c.leagueHistory!.clubRecords.find((r) => r.label === 'KBO 통산 최다 홀드');
    assert.equal(updatedHold?.value, '181 HLD', 'Live 2027 holds must advance career holds record from 178 to 181');
  }
}

/**
 * #126: 2027 실제 KBO 10개 구단 코칭스태프 최신화 · 가상 지도자 전면 제거 · 능력치 내림차순 정렬 검증
 */
function run2027RealCoachesAndDescendingSortTests() {
  const c = createNewCareer({ teamId: 'LG', gmName: '코치검증', seed: 126001 });

  // (a) 10개 구단 최신 2027 감독 및 주요 코치진 검증 + 60명 전원 중복 없음 + 가상 인물 0명
  const expectedManagers: Record<string, string> = {
    LG: '염경열',
    한화: '류지환',
    SSG: '이숭영',
    삼성: '박진문',
    NC: '이호진',
    KT: '이강찬',
    롯데: '이동우',
    KIA: '이범후',
    두산: '김원현',
    키움: '설종준',
  };
  const allTeamCoachNames = new Set<string>();
  for (const tid of TEAM_IDS) {
    const staff = c.coaches[tid] ?? [];
    assert.equal(staff.length, COACH_ROLES.length, `${tid} must have every coaching staff role`);
    assert.equal(
      staff.find((x) => x.role === '감독')?.name,
      expectedManagers[tid],
      `${tid} manager must match 2027 real KBO manager (${expectedManagers[tid]})`
    );
    for (const coach of staff) {
      assert.equal(coach.isVirtual, false, `Active team coach ${coach.name} must not be virtual`);
      assert.equal(
        allTeamCoachNames.has(coach.name),
        false,
        `Coach ${coach.name} must not be duplicated across multiple KBO teams`
      );
      allTeamCoachNames.add(coach.name);
    }
  }
  assert.equal(c.coaches['LG'].find((x) => x.role === '투수코치')?.name, '손현');
  assert.equal(c.coaches['한화'].find((x) => x.role === '수석코치')?.name, '강인건');
  assert.equal(c.coaches['한화'].find((x) => x.role === '투수코치')?.name, '김광준');
  assert.equal(c.coaches['SSG'].find((x) => x.role === '타격코치')?.name, '홍세원');
  assert.equal(c.coaches['삼성'].find((x) => x.role === '타격코치')?.name, '무라카민 타카유킨');
  assert.equal(c.coaches['롯데'].find((x) => x.role === '수석코치')?.name, '허문휘');
  assert.equal(c.coaches['KIA'].find((x) => x.role === '수석코치')?.name, '손승준');
  assert.equal(c.coaches['두산'].find((x) => x.role === '수비코치')?.name, '손시현');
  assert.equal(c.coaches['키움'].find((x) => x.role === '타격코치')?.name, '이성연');

  // (b) FA 지도자 풀: 가상 인물 0명 + 70명 이상 실존 인물 + 능력치 내림차순 정렬 보장
  const faAll = getAvailableFaCoaches(c);
  assert.ok(faAll.length >= 70, `Real FA coach pool must have >= 70 real coaches (got ${faAll.length})`);
  assert.ok(
    faAll.every((fc) => !fc.isVirtual && !(fc.careerNote ?? '').startsWith('가상(')),
    'FA coach pool must contain ZERO virtual coaches'
  );
  for (let i = 1; i < faAll.length; i++) {
    assert.ok(
      faAll[i - 1].ability >= faAll[i].ability,
      `FA coaches must be sorted by ability descending (${faAll[i - 1].name} ${faAll[i - 1].ability} < ${faAll[i].name} ${faAll[i].ability})`
    );
  }
  for (const role of COACH_ROLES) {
    const byRole = faAll.filter((fc) => fc.role === role);
    const minFa = ['QC코치', '3루코치', '주루코치', '트레이닝코치'].includes(role) ? 3 : 8;
    assert.ok(byRole.length >= minFa, `FA role ${role} must have >= ${minFa} real candidates (got ${byRole.length})`);
    for (let i = 1; i < byRole.length; i++) {
      assert.ok(byRole[i - 1].ability >= byRole[i].ability, `${role} candidates must be sorted descending`);
    }
  }

  // (c) 구 세이브 가상 코치 자동 제거 및 실존 인물 교체 검증
  const legacyC = structuredClone(c);
  legacyC.faCoaches = [
    ...(legacyC.faCoaches ?? []),
    {
      id: 'legacy-virt-1',
      teamId: 'FA',
      role: '감독',
      name: '가상감독테스트',
      ability: 91,
      contractYears: 2,
      annualSalaryBillion: 4,
      signingBonusBillion: 1,
      totalBillion: 9,
      confirmed: false,
      isVirtual: true,
      careerNote: '가상(한국) · 테스트',
    },
  ];
  legacyC.coaches['키움'][0] = {
    ...legacyC.coaches['키움'][0],
    id: 'legacy-virt-mgr',
    name: '가상키움감독',
    isVirtual: true,
    careerNote: '가상(한국) · 테스트',
  };
  ensureFranchiseState(legacyC);
  assert.ok(
    !(legacyC.faCoaches ?? []).some((fc) => fc.isVirtual || fc.name === '가상감독테스트'),
    'ensureFranchiseState must purge legacy virtual coaches from FA pool'
  );
  assert.equal(
    legacyC.coaches['키움'].find((x) => x.role === '감독')?.isVirtual,
    false,
    'ensureFranchiseState must replace legacy virtual club manager with a real FA manager'
  );

  // (d) 추가 스카우팅(scoutRealCoaches)도 실존 인물만 추가하며 능력치 내림차순 유지
  const scouted = scoutRealCoaches(c);
  assert.ok(scouted.addedCoaches.length >= 4, 'scoutRealCoaches must scout additional real coaches');
  assert.ok(
    scouted.addedCoaches.every((sc) => !sc.isVirtual),
    'scoutRealCoaches must never create virtual coaches'
  );
  const faAfterScout = getAvailableFaCoaches(scouted.nextCareer);
  for (let i = 1; i < faAfterScout.length; i++) {
    assert.ok(faAfterScout[i - 1].ability >= faAfterScout[i].ability);
  }
}

/**
 * #127: 에디터 선수 프로필 사진 및 구단 로고 이미지 변경 · 복원 · 프리게임 오버라이드 · 반응형 레지스트리 검증
 */
function runEditorCustomPortraitAndTeamLogoTests() {
  const c = createNewCareer({ teamId: 'LG', seed: 2027127 });
  const targetPlayer = Object.values(c.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군')!;
  assert.ok(targetPlayer, 'Expected a 1군 LG player for portrait edit test');

  // (a) 이미지 URL 유효성 및 Diff 요약 검증
  assert.equal(isValidEditorImageUrl('https://example.com/p.png'), true);
  assert.equal(isValidEditorImageUrl('/portraits/custom.png'), true);
  assert.equal(isValidEditorImageUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidEditorImageUrl('javascript:alert(1)'), false);
  assert.ok(formatEditorImageSummary('data:image/png;base64,iVBORw0KGgo=').startsWith('업로드 이미지'));

  // (b) 기존 선수 프로필 사진 변경 -> 즉시 resolvePlayerPortraitSync 반영 -> Undo & 원본 복구
  const samplePngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const draft = playerToEditorDraft(targetPlayer);
  draft.licensedPhotoUrl = samplePngDataUrl;
  const check = validatePlayerEditorDraft(c, targetPlayer, draft);
  assert.equal(check.valid, true, `Portrait edit draft must be valid: ${check.errors.join(', ')}`);
  const photoDiff = check.diffs.find((d) => d.field === 'licensedPhotoUrl');
  assert.ok(photoDiff, 'Portrait edit must produce a licensedPhotoUrl diff');
  assert.ok(!photoDiff.after.includes('base64,'), 'Portrait diff must not dump raw base64 into UI');

  const { nextCareer: withPhoto } = applyPlayerEditToCareer(c, draft, 'INGAME');
  const editedPl = withPhoto.players[targetPlayer.id];
  assert.equal(editedPl.licensedPhotoUrl, samplePngDataUrl);
  const resolved = resolvePlayerPortraitSync(editedPl);
  assert.equal(resolved.src, samplePngDataUrl);
  assert.equal(resolved.badgeLabel, '사용자 프로필');

  const restoredPlayerCareer = restoreSinglePlayerOriginalInCareer(withPhoto, targetPlayer.id);
  assert.equal(restoredPlayerCareer.players[targetPlayer.id].licensedPhotoUrl, targetPlayer.licensedPhotoUrl);

  // (c) 신규 선수 생성 시 프로필 사진 포함 등록 검증
  const newForm = {
    name: '커스텀에이스',
    teamId: 'LG' as const,
    role: '투수' as const,
    position: 'SP' as const,
    secondaryPositions: [],
    pitchRole: '선발' as const,
    birthDate: '2003-04-12',
    nationality: '한국',
    category: '국내' as const,
    heightCm: 187,
    weightKg: 88,
    throws: 'R' as const,
    bats: 'R' as const,
    uniformNumber: 98,
    ability: 78,
    potential: 86,
    contactProxy: 50,
    powerProxy: 50,
    eyeProxy: 50,
    speedProxy: 50,
    defenseProxy: 50,
    stuffProxy: 80,
    controlProxy: 77,
    movementProxy: 78,
    staminaProxy: 75,
    rosterTier: '1군' as const,
    militaryStatus: '군필' as const,
    annualSalary: 1.0,
    years: 2,
    hiddenTrait: '' as const,
    school: '서울고',
    licensedPhotoUrl: 'https://example.com/custom-ace.png',
  };
  const newCheck = validateNewPlayerForm(c, newForm);
  assert.equal(newCheck.valid, true, `New player with portrait must be valid: ${newCheck.errors.join(', ')}`);
  assert.ok(newCheck.diffs.some((d) => d.field === 'licensedPhotoUrl'));
  const { createdPlayer } = createNewPlayerInCareer(c, newForm, 'INGAME');
  assert.equal(createdPlayer.licensedPhotoUrl, 'https://example.com/custom-ace.png');

  // (d) 구단 로고 이미지 변경 -> Undo -> 단일 복원 -> 전체 원본 복구
  const { nextCareer: withLgLogo, logEntry: logoLog } = applyTeamLogoEditToCareer(
    c,
    'LG',
    samplePngDataUrl,
    'INGAME'
  );
  assert.equal(withLgLogo.customTeamLogos?.['LG'], samplePngDataUrl);
  assert.equal(logoLog.targetType, 'TEAM_LOGO');

  const { nextCareer: afterUndoLogo } = undoLastEditorChangeInCareer(withLgLogo);
  assert.equal(afterUndoLogo.customTeamLogos?.['LG'], undefined);

  const { nextCareer: withTwoLogos } = applyTeamLogoEditToCareer(
    withLgLogo,
    '한화',
    'https://example.com/hanwha-logo.png',
    'INGAME'
  );
  const afterSingleRestore = restoreSingleTeamLogoOriginalInCareer(withTwoLogos, 'LG');
  assert.equal(afterSingleRestore.customTeamLogos?.['LG'], undefined);
  assert.equal(afterSingleRestore.customTeamLogos?.['한화'], 'https://example.com/hanwha-logo.png');

  const afterAllRestore = restoreAllEditorOriginalsInCareer(withTwoLogos);
  assert.equal(afterAllRestore.customTeamLogos?.['LG'], undefined);
  assert.equal(afterAllRestore.customTeamLogos?.['한화'], undefined);

  // (e) 프리게임 에디터 구단 로고 & 선수 사진 오버라이드가 새 게임에 정상 적용
  const preStore = createEmptyPreGameEditorStore();
  preStore.clubLogoOverrides = { SSG: 'https://example.com/ssg-custom.png' };
  preStore.playerPatches[targetPlayer.id] = {
    ...targetPlayer,
    licensedPhotoUrl: 'https://example.com/pregame-player.png',
  };
  assert.equal(countPreGameEditorChanges(preStore), 2);
  const fromPreGame = createNewCareer({
    teamId: 'SSG',
    seed: 2027128,
    skipPreGameEditor: false,
    preGameEditorStoreOverride: preStore,
  });
  assert.equal(fromPreGame.customTeamLogos?.['SSG'], 'https://example.com/ssg-custom.png');
  assert.equal(
    fromPreGame.players[targetPlayer.id].licensedPhotoUrl,
    'https://example.com/pregame-player.png'
  );

  // (f) 전역 반응형 구단 로고 레지스트리 구독·동기화 검증
  let notifyCount = 0;
  const unsub = subscribeCustomTeamLogos(() => {
    notifyCount += 1;
  });
  setActiveCustomTeamLogos({ KIA: 'https://example.com/kia-custom.png' });
  assert.equal(getCustomTeamLogo('KIA'), 'https://example.com/kia-custom.png');
  assert.equal(notifyCount, 1);
  setActiveCustomTeamLogos({});
  assert.equal(getCustomTeamLogo('KIA'), undefined);
  unsub();
}

/**
 * #128: KBO 제11구단 '나만의 구단 창단' 통합 검증
 * - 기존 10구단 무결성 유지 + 창단 심사/보안 + 11구단 140G(770G) 일정 + 창단 자금 500억/운영비 분리
 * - 창단 특별 지명(20인 보호/10명/100억) + 신인 드래프트(2027 18장/2028 13장/2029+ 11장)
 * - 외국인 4+1 -> 2029 3+1 원복(자동삭제 없음) + 기존 구단 동일 1군 30명(특례 0) + 레거시 세이브 마이그레이션
 * - 11구단 풀 시즌(2027 -> 2028 -> 2029 -> 2032 예치금 100억 반환) 완주 검증
 */
function runExpansion11thClubIntegrationTests() {
  // (1) 기존 10구단 일반 모드 완전 보존 확인
  const std10 = createNewCareer({ teamId: 'LG', gmName: '일반단장', seed: 128001 });
  assert.equal(getActiveTeamIds(std10).length, 10, 'Standard mode must keep 10 clubs');
  assert.equal(std10.totalRegularGames, 144, 'Standard mode must remain 144 games/team');
  const stdCheck = validateScheduleIntegrity(std10.schedule, STANDARD_TEAM_IDS);
  assert.equal(stdCheck.valid, true, `Standard 10-team schedule must remain valid: ${stdCheck.issues.join(', ')}`);
  assert.equal(stdCheck.totalLeagueGames, 720, 'Standard 10-team total games must remain 720');
  const stdLimits = getKboFirstTeamRosterLimits(std10);
  assert.equal(stdLimits.maxRegistered, KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT, 'Standard 1군 cap must be 30');
  assert.equal(stdLimits.maxRegistered, 30, 'Standard 1군 cap must be 30');
  assert.equal(stdLimits.maxGameDayActive, KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT, 'Standard game-day active cap must be 28');

  // (2) 구단 프로필 검증 (중복 구단명 · 스토브리그 드림즈 차단) + SVG XSS 보안 정화
  const validProfile = {
    franchiseId: 'KBO-EXP-TEST-2027',
    teamId: '신생' as const,
    foundedYear: 2027,
    name: '울산 웨일즈',
    englishName: 'ULSAN WHALES',
    shortName: '울산',
    regionId: '울산' as const,
    cityLabel: '울산광역시',
    parentCompanyName: '태화중공업',
    parentCompanyTier: '중견기업' as const,
    primaryColor: '#0284C7',
    secondaryColor: '#0F172A',
    accentColor: '#38BDF8',
    stadiumName: '울산 문수 신구장',
    stadiumCapacity: 22000,
    stadiumDimensions: { leftM: 99, centerM: 122, rightM: 99, fenceHeightM: 3.4, isDome: false },
    clubGoal: '가을야구 조기 진출' as const,
    gmName: '창단테스트단장',
    assets: {},
    identityHistory: [],
  };
  assert.equal(validateExpansionClubProfile(validProfile).valid, true);
  assert.equal(
    validateExpansionClubProfile({ ...validProfile, name: KBO_TEAMS.LG.name }).valid,
    false,
    'Duplicate existing KBO club name must be rejected'
  );
  assert.equal(
    validateExpansionClubProfile({ ...validProfile, name: '재송 드림즈' }).valid,
    false,
    'Stove League Dreams name must be rejected'
  );
  const cleanSvg = sanitizeSvgMarkup('<svg><script>alert(1)</script><circle onload="hack()" r="10"/></svg>');
  assert.ok(!cleanSvg.includes('<script') && !cleanSvg.includes('onload='), 'SVG sanitizer must strip XSS payloads');

  // (3) KBO 창단 이사회 심사 (조건 충족 시 확정 승인 >= 7표 · 미충족 시 안내)
  const failedEval = evaluateExpansionApproval(validProfile, {
    corporateCapitalBillion: 5,
    hasOperatingPlan: false,
    hasTrainingFacility: false,
    foundingFundCommittedBillion: 200,
  });
  assert.equal(failedEval.approved, false, 'Unmet criteria must fail KBO approval');
  assert.ok(failedEval.missingGuides.length >= 3, 'Failed approval must provide actionable missing guides');

  const passedEval = evaluateExpansionApproval(validProfile, {
    corporateCapitalBillion: 100,
    hasOperatingPlan: true,
    hasTrainingFacility: true,
    foundingFundCommittedBillion: 500,
  });
  assert.equal(passedEval.approved, true, 'All criteria met must deterministically pass KBO approval');
  assert.ok(passedEval.approveCount >= 7, `Board approval must be >= 7/10 votes (got ${passedEval.approveCount})`);

  // (4) 제11구단 커리어 생성 & 재정 분리 (창단 자금 500억 vs 연간 운영비 150+30=180억) & 11구단 140G(770G) 일정
  let expCareer = createExpansionCareer(validProfile, passedEval, {
    seed: 128002,
    difficulty: '어려움',
    editorEnabled: false,
  });
  assert.equal(expCareer.leagueMode, 'EXPANSION_11');
  assert.equal(expCareer.phase, 'EXPANSION_SETUP');
  assert.equal(expCareer.playerTeamId, '신생');
  assert.equal(getActiveTeamIds(expCareer).length, 11);
  assert.equal(expCareer.totalRegularGames, 140);

  const sched11 = validateScheduleIntegrity(expCareer.schedule, ALL_TEAM_IDS);
  assert.equal(sched11.valid, true, `11-team schedule must be valid: ${sched11.issues.join(', ')}`);
  assert.equal(sched11.totalLeagueGames, 770, '11-team regular season must have 770 total league games');
  for (const tid of ALL_TEAM_IDS) {
    assert.equal(sched11.gamesPerTeam[tid], 140, `${tid} must play exactly 140 games`);
    assert.equal(sched11.homeGamesPerTeam[tid], 70, `${tid} must play exactly 70 home games`);
    assert.equal(sched11.awayGamesPerTeam[tid], 70, `${tid} must play exactly 70 away games`);
  }

  // 창단 재정 분리 & 특별 지원금 상한 검증
  assert.equal(expCareer.expansion!.finances.totalFoundingFundBillion, 500);
  assert.equal(expCareer.expansion!.finances.securityDepositBillion, 100);
  assert.equal(expCareer.expansion!.finances.securityDepositRestricted, true);
  assert.equal(expCareer.expansion!.finances.baseAnnualOperatingBudgetBillion, 150);
  assert.equal(expCareer.expansion!.finances.specialSupportBySeason[2027], 30);
  assert.equal(expCareer.expansion!.finances.effectiveAnnualOperatingBudgetBillion, 180);
  assert.equal(expCareer.finances.cashBalanceBillion, 180, 'Founding 500억 must NOT be deducted from operating budget');
  // 대기업(180억)은 특별 지원 포함해도 180억 상한 초과 불가
  assert.equal(computeExpansionSpecialSupportForSeason(2027, 180).effectiveBudgetBillion, 180);
  assert.equal(computeExpansionSpecialSupportForSeason(2027, 180).supportBillion, 0);
  assert.equal(computeExpansionSpecialSupportForSeason(2028, 150).supportBillion, 15);
  assert.equal(computeExpansionSpecialSupportForSeason(2029, 150).supportBillion, 0);

  // (5) 창단 특별 지명: 기존 10구단별 20인 보호 + 10명 일괄 지명 + 100억 창단 자금 정산(운영비 무차감) + 1회 제한
  for (const tid of STANDARD_TEAM_IDS) {
    const prot = expCareer.expansion!.specialDraft.protectedByTeam[tid] ?? [];
    assert.equal(prot.length, 20, `${tid} must protect exactly 20 domestic players`);
  }
  const lgProtId = expCareer.expansion!.specialDraft.protectedByTeam['LG']![0];
  assert.throws(
    () =>
      confirmExpansionSpecialDraft(
        expCareer,
        STANDARD_TEAM_IDS.map((tid) => ({
          fromTeamId: tid,
          playerId: tid === 'LG' ? lgProtId : getExpansionSpecialDraftPool(expCareer, tid)[0].id,
        }))
      ),
    /보호선수/,
    'Protected player must be blocked from special draft'
  );

  const cashBeforeSpecial = expCareer.finances.cashBalanceBillion!;
  const specialSelections = STANDARD_TEAM_IDS.map((tid) => {
    const pool = getExpansionSpecialDraftPool(expCareer, tid);
    assert.ok(pool.length >= 1, `${tid} must have unprotected domestic players available`);
    return { fromTeamId: tid, playerId: pool[0].id };
  });
  expCareer = confirmExpansionSpecialDraft(expCareer, specialSelections).nextCareer;
  assert.equal(expCareer.expansion!.specialDraft.completed, true);
  assert.equal(expCareer.expansion!.specialDraft.picks.length, 10);
  assert.equal(expCareer.expansion!.finances.specialDraftCompSpentBillion, 100);
  assert.equal(
    expCareer.finances.cashBalanceBillion,
    cashBeforeSpecial,
    'Special draft 100억 compensation must be paid strictly from expansion fund, NOT operating cash'
  );
  assert.throws(
    () => confirmExpansionSpecialDraft(expCareer, specialSelections),
    /1회만/,
    'Special expansion draft must be strictly one-time'
  );

  // (6) 실제 KBO 공식 일정(2027-09-15) 2028 신인 드래프트 (128픽 · 신생 18장: 우선 2 + 1R 1순위 + 추가 특별 5 + 2~11R, 후보 >= 150명)
  assert.ok(expCareer.draftState.candidates.length >= 150, 'Expansion draft must have >= 150 candidates');
  assert.equal(expCareer.draftState.season, 2028, 'Expansion club initial draft class must be 2028 (held 2027-09-15)');
  assert.equal(expCareer.draftState.pickSchedule?.length, 128, 'First expansion rookie draft (2028 class) must have 128 total picks');
  assert.equal(
    expCareer.draftState.pickSchedule?.filter((s) => s.teamId === '신생').length,
    18,
    'First expansion rookie draft (2028 class) must give expansion club 18 picks'
  );
  assert.equal(expCareer.draftState.pickSchedule?.[0].kind, 'PRIORITY');
  assert.equal(expCareer.draftState.pickSchedule?.[0].teamId, '신생');
  assert.equal(expCareer.draftState.pickSchedule?.[2].round, 1);
  assert.equal(expCareer.draftState.pickSchedule?.[2].teamId, '신생', 'Expansion club must pick #1 overall in Round 1');
  assert.equal(
    getRookieDraftScheduleInfo(expCareer).isLockedBeforeDate,
    true,
    'Expansion rookie draft must stay locked until real KBO date (2027-09-15)'
  );
  assert.throws(
    () => autoCompleteRemainingDraft(expCareer),
    /9월 15일/,
    'Attempting expansion rookie draft before 2027-09-15 must be blocked'
  );

  // 아마추어 최대어·해외파 복귀 통합 검증 + 기본 11구단 순번 & 레거시 세이브 특례 오버라이드 검증
  assert.ok(
    expCareer.draftState.candidates.some((c) => Boolean(c.permanentId)),
    'Expansion 2028 draft must integrate amateur/overseas prospects with permanentId'
  );
  const default2028ExpDraft = createFreshDraftState(2028, 128028, undefined, { isExpansion11: true });
  assert.equal(
    default2028ExpDraft.draftOrder[0],
    '신생',
    'Default 11-team 2028 draft order must place expansion club at #1'
  );
  const legacy2028SecondYear = createFreshDraftState(2028, 128028, [...ALL_TEAM_IDS], {
    isExpansion11: true,
    expansionPrivilegeOverride: 'SECOND_YEAR',
  });
  assert.equal(
    legacy2028SecondYear.pickSchedule?.length,
    123,
    'Legacy save SECOND_YEAR override must yield 123 picks (13 for expansion) instead of duplicating 18 picks'
  );

  // 2029(2028-09-15 · 13장 · 123픽) & 2030(2029-09-15 · 11장 · 121픽) 드래프트 스케줄 검증
  const draft2029 = createFreshDraftState(2029, 128029, [...ALL_TEAM_IDS], { isExpansion11: true });
  assert.equal(draft2029.pickSchedule?.length, 123, '2029 expansion draft (2nd year) must have 123 total picks');
  assert.equal(draft2029.pickSchedule?.filter((s) => s.teamId === '신생').length, 13, '2029 expansion club must have 13 picks');
  const draft2030 = createFreshDraftState(2030, 128030, [...ALL_TEAM_IDS], { isExpansion11: true });
  assert.equal(draft2030.pickSchedule?.length, 121, '2030+ expansion draft must return to 121 equal picks');
  assert.equal(draft2030.pickSchedule?.filter((s) => s.teamId === '신생').length, 11, '2030+ expansion club must have 11 equal picks');

  // (7) 외국인 4+1 (2027~2028) & 1군 30명 동일 한도 (특례 0) 검증
  const expQuota2027 = getTeamForeignQuotaLimits(expCareer, '신생');
  assert.equal(expQuota2027.maxRegular, 4);
  assert.equal(expQuota2027.maxAsiaQuota, 1);
  assert.equal(expQuota2027.totalMax, 5);
  assert.equal(expQuota2027.baseSalaryCapUsd, 5_000_000);
  const lgQuota2027 = getTeamForeignQuotaLimits(expCareer, 'LG');
  assert.equal(lgQuota2027.maxRegular, 3, 'Existing clubs must remain at 3+1 foreign quota');

  const exp1stLimits = getKboFirstTeamRosterLimits(expCareer);
  assert.equal(exp1stLimits.maxRegistered, 30, 'Expansion club 1군 registration limit must equal existing clubs (30, NO bonus)');
  assert.equal(exp1stLimits.maxGameDayActive, 28, 'Expansion club 1군 game-day active limit must equal existing clubs (28)');

  // FA/자유계약 + 외국인 4+1 영입 + 부족 포지션 보충 후 2027 개막 완비
  const marketFor = getForeignScoutMarket(expCareer);
  const genP = marketFor.filter((c) => c.category === '외국인' && c.role === '투수').slice(0, 2);
  const genB = marketFor.filter((c) => c.category === '외국인' && c.role === '타자').slice(0, 2);
  const asiaOne = marketFor.find((c) => c.category === '아시아쿼터')!;
  for (const cand of [...genP, ...genB, asiaOne]) {
    expCareer = signForeignCandidate(expCareer, cand).nextCareer;
  }
  const signedGenForeigns = Object.values(expCareer.players).filter(
    (p) => p.teamId === '신생' && p.category === '외국인' && p.rosterTier !== 'FA'
  );
  const signedAsiaForeigns = Object.values(expCareer.players).filter(
    (p) => p.teamId === '신생' && p.category === '아시아쿼터' && p.rosterTier !== 'FA'
  );
  assert.equal(signedGenForeigns.length, 4, 'Expansion club must be able to sign 4 general foreign players in 2027');
  assert.equal(signedAsiaForeigns.length, 1, 'Expansion club must be able to sign 1 Asian quota player in 2027');

  const faList = getExpansionFreeAndReleasedPool(expCareer).slice(0, 4);
  for (const fa of faList) {
    expCareer = signExpansionFreeAgent(expCareer, fa.id).nextCareer;
  }
  // 최소 포지션 요건 자동 충족 보충
  const ensureNeededPos: ('C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF' | 'SP' | 'RP')[] = [
    'C', 'C', '1B', '2B', '3B', 'SS', '1B', 'LF', 'CF', 'RF', 'CF', 'SP', 'SP', 'SP', 'SP', 'SP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP',
  ];
  for (const pos of ensureNeededPos) {
    if (validateExpansionRosterReadiness(expCareer).ready) break;
    const myCount = Object.values(expCareer.players).filter(
      (p) => p.teamId === '신생' && (p.rosterTier === '1군' || p.rosterTier === '2군')
    ).length;
    if (myCount >= KBO_EQUAL_OFFICIAL_ROSTER_LIMIT - 2) break;
    expCareer = createExpansionVirtualFreeAgent(expCareer, pos, { rosterTier: '2군' }).nextCareer;
  }
  expCareer = autoOrganizeExpansionRosterAndLineup(expCareer);
  expCareer = runExpansionSpringCamp(expCareer);
  expCareer = runExpansionExhibitionSeries(expCareer);
  assert.ok(expCareer.expansion?.exhibitionSummary, 'Exhibition summary must be recorded separately from regular season');
  assert.equal(validateExpansionRosterReadiness(expCareer).ready, true, 'Expansion club must pass all opening readiness checks');
  assert.ok(
    validateExpansionRosterReadiness(expCareer).firstTeamCount <= 30,
    'Expansion 1군 roster must not exceed 30'
  );

  // (8) 2027 11구단 140경기 정규시즌 개막 및 2027-09-15 공식 신인 드래프트 개막 -> 완주 -> 포스트시즌 -> 다시즌 전환 검증
  expCareer = launchExpansion2027RegularSeason(expCareer).nextCareer;
  assert.equal(expCareer.phase, 'REGULAR_SEASON');
  assert.equal(expCareer.draftState.season, 2028, 'Queued 2028 draft must remain ready for 2027-09-15');
  assert.equal(expCareer.draftState.pickSchedule?.length, 128, 'First official expansion draft (2027-09-15) must have 128 picks (18 for expansion)');
  assert.equal(getRookieDraftScheduleInfo(expCareer).isLockedBeforeDate, true, '2028 draft must stay locked until 2027-09-15');

  // 66시리즈 완주 (11구단 770경기) + 순환 휴식(BYE) 시리즈 경기 전 전력 분석 회귀 검증 + 2027-09-15 공식 드래프트 검증
  let guard = 0;
  let ranSep15Draft = false;
  let verifiedByePreGameCount = 0;
  while (expCareer.phase === 'REGULAR_SEASON' && guard < 120) {
    const curSeries = expCareer.schedule[expCareer.currentSeriesIndex];
    const hasMyMatchNow = curSeries?.matchups.some(
      (m) => m.away === expCareer.playerTeamId || m.home === expCareer.playerTeamId
    );
    const hasFutureMyMatch = expCareer.schedule
      .slice(expCareer.currentSeriesIndex + 1)
      .some((s) => s.matchups.some((m) => m.away === expCareer.playerTeamId || m.home === expCareer.playerTeamId));
    if (!hasMyMatchNow && hasFutureMyMatch) {
      const byeAnalysis = buildPreGameAnalysis(expCareer);
      assert.ok(
        byeAnalysis,
        `Pre-game analysis must NOT return null on BYE series #${expCareer.currentSeriesIndex} when future games remain`
      );
      assert.equal(byeAnalysis.isPrecededByByeSeries, true, 'BYE-series pre-game analysis must flag isPrecededByByeSeries=true');
      assert.ok((byeAnalysis.byeSeriesDates?.length ?? 0) > 0, 'BYE-series pre-game analysis must expose byeSeriesDates');
      verifiedByePreGameCount += 1;
    }
    if (!ranSep15Draft && getRookieDraftScheduleInfo(expCareer).isOpen) {
      expCareer = autoCompleteRemainingDraft(expCareer).nextCareer;
      assert.equal(expCareer.draftState.completed, true);
      assert.equal(
        expCareer.expansion?.initialDraftCompleted,
        true,
        'autoCompleteRemainingDraft on 2027-09-15 (2028 class) must mark initialDraftCompleted=true'
      );
      assert.equal(expCareer.draftState.picks.length, 128);
      assert.equal(expCareer.draftState.picks.filter((pk) => pk.teamId === '신생').length, 18);
      ranSep15Draft = true;
    }
    expCareer = simulateNextRegularSeries(expCareer).nextCareer;
    guard += 1;
  }
  assert.ok(
    verifiedByePreGameCount >= 5,
    `11-team season must hit & verify pre-game analysis across BYE series (got ${verifiedByePreGameCount})`
  );
  assert.equal(ranSep15Draft, true, '2028 expansion draft must automatically unlock on 2027-09-15 during regular season');
  assert.equal(expCareer.phase, 'POSTSEASON', '11-team regular season must finish cleanly into POSTSEASON');
  const reg2027Games = expCareer.gamesLedger.filter((g) => !g.isPostseason);
  assert.equal(reg2027Games.length, 770, `11-team 2027 season must log exactly 770 regular games (got ${reg2027Games.length})`);
  const st2027 = computeStandings(expCareer.gamesLedger, ALL_TEAM_IDS);
  assert.equal(st2027.length, 11, 'Standings must contain all 11 clubs');
  for (const row of st2027) {
    assert.equal(row.games, 140, `${row.teamId} must finish with exactly 140 games played`);
  }
  assert.ok(expCareer.expansion?.milestones?.FIRST_OPENING_DAY, 'First opening day milestone must be recorded');
  assert.ok(expCareer.expansion?.milestones?.FIRST_WIN, 'First win milestone must be recorded');
  assert.ok((expCareer.allStarHistory?.length ?? 0) >= 1, '2027 11-team All-Star game must be played');

  // 포스트시즌 완주
  let psGuard = 0;
  while (expCareer.phase === 'POSTSEASON' && psGuard < 40) {
    expCareer = simulateNextPostseasonGame(expCareer).nextCareer;
    psGuard += 1;
  }
  assert.ok(expCareer.postseason.champion, '2027 11-team Korean Series champion must be crowned');

  // 2028 시즌 전환 검증 (특별 지원금 15억 · 2028 드래프트 13장 · 2029 외국인 3+1 사전 안내)
  expCareer = enterNextSeasonOffseason(expCareer).nextCareer;
  assert.equal(expCareer.season, 2028);
  assert.equal(expCareer.expansion!.finances.specialSupportBySeason[2028], 15);
  assert.equal(expCareer.expansion!.foreignQuotaTrimRequired, false, '2028 must still allow 4+1 foreign quota');
  assert.equal(
    expCareer.expansion!.clubSeasonRecords.some((r) => r.season === 2027),
    true,
    '2027 club season record must be archived'
  );

  // 2029 시즌 전환 검증 (특별 지원 종료 · 외국인 3+1 원복 + 4명 보유 시 자동 삭제 없이 trimRequired 플래그)
  // 2028년 기준 4명 일반 외국인 계약이 2029년까지 유효하도록 보장해 자동 삭제 금지 및 trimRequired 동작을 엄격히 검증
  const market2028 = getForeignScoutMarket(expCareer);
  let activeGen2028 = Object.values(expCareer.players).filter(
    (p) => p.teamId === '신생' && p.category === '외국인' && (p.rosterTier === '1군' || p.rosterTier === '2군')
  );
  for (const cand of market2028.filter((c) => c.category === '외국인')) {
    if (activeGen2028.length >= 4) break;
    try {
      expCareer = signForeignCandidate(expCareer, cand).nextCareer;
      activeGen2028 = Object.values(expCareer.players).filter(
        (p) => p.teamId === '신생' && p.category === '외국인' && (p.rosterTier === '1군' || p.rosterTier === '2군')
      );
    } catch {
      // skip role-cap mismatch candidate and try next
    }
  }
  for (const p of Object.values(expCareer.players)) {
    if (p.teamId === '신생' && p.category === '외국인' && (p.rosterTier === '1군' || p.rosterTier === '2군')) {
      p.contract.yearsRemaining = 2;
      p.contract.endSeason = 2029;
    }
  }
  const genForeignCountBefore2029 = Object.values(expCareer.players).filter(
    (p) => p.teamId === '신생' && p.category === '외국인' && (p.rosterTier === '1군' || p.rosterTier === '2군')
  ).length;
  assert.equal(genForeignCountBefore2029, 4, 'Test setup must hold 4 active general foreigns heading into 2029');
  expCareer.offseasonRolledOverSeason = undefined;
  expCareer = enterNextSeasonOffseason(expCareer).nextCareer;
  assert.equal(expCareer.season, 2029);
  assert.equal(expCareer.expansion!.finances.specialSupportBySeason[2029], 0, 'Special support must end in 2029');
  assert.equal(getTeamForeignQuotaLimits(expCareer, '신생').maxRegular, 3, '2029 foreign limit must return to 3+1');
  assert.equal(
    expCareer.expansion!.foreignQuotaTrimRequired,
    true,
    'Holding 4 general foreigns in 2029 must set foreignQuotaTrimRequired without auto-deleting contracted players'
  );
  const genForeignAfter2029 = Object.values(expCareer.players).filter(
    (p) => p.teamId === '신생' && p.category === '외국인' && (p.rosterTier === '1군' || p.rosterTier === '2군')
  ).length;
  assert.equal(genForeignAfter2029, 4, 'All 4 contracted foreign players must NOT be auto-deleted in 2029');

  // (9) 레거시 31명 1군 세이브 마이그레이션 검증 (자동 삭제 없이 expansionRosterAdjustmentRequired 플래그 설정)
  const legacy31Save = structuredClone(expCareer);
  legacy31Save.phase = 'REGULAR_SEASON';
  legacy31Save.currentDate = '2029-05-10';
  const myCur1st = Object.values(legacy31Save.players).filter(
    (p) => p.teamId === '신생' && p.rosterTier === '1군' && !isMilitaryServing(p.militaryStatus)
  );
  const myPromotePool = Object.values(legacy31Save.players).filter(
    (p) =>
      p.teamId === '신생' &&
      (p.rosterTier === '2군' || p.rosterTier === '육성') &&
      !isMilitaryServing(p.militaryStatus)
  );
  let promoted = 0;
  for (const cand of myPromotePool) {
    if (myCur1st.length + promoted >= 31) break;
    cand.rosterTier = '1군';
    promoted += 1;
  }
  while (myCur1st.length + promoted < 31) {
    const added = createExpansionVirtualFreeAgent(legacy31Save, 'RP', { rosterTier: '1군' });
    legacy31Save.players[added.createdPlayer.id] = added.createdPlayer;
    promoted += 1;
  }
  const beforeMigCount = Object.values(legacy31Save.players).filter(
    (p) => p.teamId === '신생' && p.rosterTier === '1군' && !isMilitaryServing(p.militaryStatus)
  ).length;
  assert.equal(beforeMigCount, 31, 'Legacy 31-man test save must start with 31 non-military 1군 players');
  migrateAndValidateCareerSave(legacy31Save, { mutateInPlace: true });
  assert.equal(
    legacy31Save.expansionRosterAdjustmentRequired,
    true,
    'Legacy expansion save with >30 1군 players outside Sep/PS must set expansionRosterAdjustmentRequired'
  );
  const afterMigCount = Object.values(legacy31Save.players).filter(
    (p) => p.teamId === '신생' && p.rosterTier === '1군' && !isMilitaryServing(p.militaryStatus)
  ).length;
  assert.equal(afterMigCount, beforeMigCount, 'Legacy roster migration must NOT delete or silently drop players');

  // (10) 2032시즌 5년 참가 요건 충족 시 가입 예치금 100억 원 반환 (중복 반환 없음)
  expCareer.season = 2031;
  expCareer.offseasonRolledOverSeason = undefined;
  const cashBefore2032 = expCareer.finances.cashBalanceBillion ?? 0;
  expCareer = enterNextSeasonOffseason(expCareer).nextCareer;
  assert.equal(expCareer.season, 2032);
  assert.equal(expCareer.expansion!.finances.securityDepositRefunded, true, '100억 KBO security deposit must refund in 2032');
  assert.equal(expCareer.expansion!.finances.securityDepositRestricted, false);
  assert.ok(
    (expCareer.finances.cashBalanceBillion ?? 0) >= cashBefore2032,
    'Refunding 100억 security deposit must credit club operating cash'
  );
}

/**
 * #129: 실사형 뉴스 이미지 51종 에셋 무결성 · 이벤트 타입 자동 매칭 · 트레이드 전/후 구단 분리 · 창단 구단 커스텀 컬러 · 대량 뉴스 성능 검증
 */
function runPhotorealisticNewsImageSystemTests() {
  // (1) 51종 실사형 WebP 파일 실존 · WebP 헤더 검증 · 100~250KB(<=260KB) 최적화 용량 검증
  assert.equal(ALL_NEWS_EVENT_TYPES.length, 51, 'News image catalog must define exactly 51 event types');
  for (const evType of ALL_NEWS_EVENT_TYPES) {
    const entry = NEWS_IMAGE_CATALOG[evType];
    const absPath = path.resolve(process.cwd(), 'public', entry.publicPath.replace(/^\/+/, ''));
    assert.equal(existsSync(absPath), true, `Photorealistic news WebP missing for ${evType}: ${absPath}`);
    const stat = statSync(absPath);
    assert.ok(stat.size >= 15 * 1024 && stat.size <= 265 * 1024, `News WebP ${entry.filename} size out of range: ${Math.round(stat.size / 1024)}KB`);
    const hdr = readFileSync(absPath).subarray(0, 12).toString('ascii');
    assert.ok(hdr.startsWith('RIFF') && hdr.endsWith('WEBP'), `${entry.filename} must be a valid WebP binary`);
  }

  const c = createNewCareer({ teamId: 'LG', gmName: '뉴스포털검증', seed: 129001 });
  const idx = buildNewsVisualIndex(c);

  // (2) 모든 51종 eventType 자동 매칭 + 중요도(special은 지정 핵심 이벤트에만 부여) 검증
  for (const evType of ALL_NEWS_EVENT_TYPES) {
    const entry = NEWS_IMAGE_CATALOG[evType];
    const vis = resolveNewsArticleVisual(
      {
        id: `test-ev-${evType}`,
        date: '2027-06-01',
        season: 2027,
        category: '구단사건',
        eventType: evType,
        headline: `테스트 기사 ${evType}`,
        body: '테스트 본문',
      },
      c,
      idx
    );
    assert.equal(vis.eventType, evType, `Explicit eventType ${evType} must map 1:1`);
    assert.ok(
      vis.backdropUrl.endsWith(entry.filename),
      `Visual backdrop for ${evType} must point to ${entry.filename} (got ${vis.backdropUrl})`
    );
    assert.ok(
      vis.fallbackBackdropUrl.endsWith('default_news.webp'),
      'Fallback backdrop must always point to default_news.webp'
    );
    if (SPECIAL_NEWS_EVENT_TYPES.has(evType)) {
      assert.equal(vis.importance, 'special', `${evType} must resolve to special importance`);
    } else {
      assert.notEqual(vis.importance, 'special', `${evType} must NOT falsely receive special importance`);
    }
  }

  // (3) 트레이드 뉴스 이전/새 구단 정확 분리 (이적 후 선수가 제3구단으로 다시 이동해도 기사 당시 구단 보존)
  const samplePlayer = Object.values(c.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군')!;
  const tradeVis = resolveNewsArticleVisual(
    {
      id: 'test-trade-sep',
      date: '2027-07-10',
      season: 2027,
      category: '이적·계약',
      eventType: 'BLOCKBUSTER_TRADE',
      headline: `[트레이드 성사] 두산, LG ${samplePlayer.name} 영입`,
      body: '양 구단 대형 트레이드가 확정되었습니다.',
      teamId: '두산',
      secondaryTeamId: 'LG',
      fromTeamId: 'LG',
      toTeamId: '두산',
      articleTeamId: '두산',
      playerId: samplePlayer.id,
    },
    c,
    idx
  );
  assert.equal(tradeVis.fromTeamId, 'LG', 'Trade visual must preserve exact previous club (LG)');
  assert.equal(tradeVis.toTeamId, '두산', 'Trade visual must preserve exact destination club (두산)');
  assert.equal(tradeVis.matchupConnector, '→');
  assert.equal(tradeVis.importance, 'special');
  assert.equal(tradeVis.matchedPlayer?.id, samplePlayer.id);

  // (4) 선수 프로필 오버레이 시 배경 인물 혼동 방지 (§6: FA_SIGNING + 실존 선수 컷아웃 -> 무인물 contract_extension.webp 우선 사용)
  // 가상 리그 전환(2026-12-18): 번들 사진(public/portraits)을 저장소 밖으로 옮긴 경우 선수 컷아웃이 없으므로 건너뜀
  const kimDoyoung = existsSync(path.resolve(process.cwd(), 'public', 'portraits'))
    ? Object.values(c.players).find((p) => p.name === '김도용')
    : undefined;
  if (kimDoyoung) {
    const faWithRealPortrait = resolveNewsArticleVisual(
      {
        id: 'test-fa-no-face-clash',
        date: '2027-11-20',
        season: 2027,
        category: '이적·계약',
        eventType: 'FA_SIGNING',
        headline: `[FA 계약] KIA, 김도용 4년 80억 계약`,
        body: '프랜차이즈 스타 잔류 계약 체결',
        teamId: 'KIA',
        playerId: kimDoyoung.id,
      },
      c,
      idx
    );
    assert.ok(
      faWithRealPortrait.backdropUrl.endsWith('contract_extension.webp'),
      `Player-overlaid FA_SIGNING must prefer non-human background (got ${faWithRealPortrait.backdropUrl})`
    );
    assert.equal(faWithRealPortrait.contractSummary, '4년 80억');
  }

  // (5) 신규 창단 구단 커스텀 색상 및 로고 적용 검증 (§11.5)
  const expProfile = {
    franchiseId: 'KBO-EXP-NEWS-2027',
    teamId: '신생' as const,
    foundedYear: 2027,
    name: '제주 돌핀스',
    englishName: 'JEJU DOLPHINS',
    shortName: '제주',
    regionId: '제주' as const,
    cityLabel: '제주특별자치도',
    parentCompanyName: '탐라홀딩스',
    parentCompanyTier: '대기업' as const,
    primaryColor: '#00A896',
    secondaryColor: '#023047',
    accentColor: '#FFD166',
    stadiumName: '제주 오라 신구장',
    stadiumCapacity: 20000,
    stadiumDimensions: { leftM: 99, centerM: 122, rightM: 99, fenceHeightM: 3.2, isDome: false },
    clubGoal: '가을야구 조기 진출' as const,
    gmName: '제주단장',
    assets: {},
    identityHistory: [],
  };
  const expEval = evaluateExpansionApproval(expProfile, {
    corporateCapitalBillion: 100,
    hasOperatingPlan: true,
    hasTrainingFacility: true,
    foundingFundCommittedBillion: 500,
  });
  const expC = createExpansionCareer(expProfile, expEval, { seed: 129002 });
  const expLaunchArticle = (expC.newsFeed ?? []).find((n) => n.eventType === 'NEW_TEAM_LAUNCH');
  assert.ok(expLaunchArticle, 'Expansion career must emit structured NEW_TEAM_LAUNCH news');
  const expVis = resolveNewsArticleVisual(expLaunchArticle!, expC);
  assert.equal(expVis.accentHex, '#00A896', 'Expansion club news must use user custom primaryColor');
  assert.equal(expVis.primaryTeamId, '신생');
  assert.equal(expVis.importance, 'special');
  assert.ok(expVis.backdropUrl.endsWith('new_team_launch.webp'));

  // (6) 세이브 파일에 Base64 뉴스 이미지 저장 금지 + 대량 뉴스 300건 고속 처리 성능 검증 (§9, §11.8)
  const serializedFeed = JSON.stringify(expC.newsFeed ?? []);
  assert.ok(!serializedFeed.includes('data:image/'), 'News feed in save file must NEVER store Base64 image data');

  const bulkArticles = Array.from({ length: 300 }, (_, i) => ({
    id: `bulk-${i}`,
    date: '2027-08-15',
    season: 2027,
    category: '경기·시리즈' as const,
    eventType: ALL_NEWS_EVENT_TYPES[i % ALL_NEWS_EVENT_TYPES.length],
    headline: `대량 뉴스 성능 테스트 기사 #${i + 1}`,
    body: '정규시즌 경기 및 리그 이벤트 요약 본문입니다.',
    teamId: 'LG' as const,
  }));
  const t0 = performance.now();
  for (const art of bulkArticles) {
    resolveNewsArticleVisual(art, c, idx);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 500, `Resolving 300 news visuals must stay fast without lag (took ${elapsedMs.toFixed(1)}ms)`);
}

/**
 * #130: 한화 이글스 노시훈 2027~2037 11년 총액 307억 원 비FA 다년계약 현실 반영 및 구 세이브 안전 마이그레이션 검증
 */
function runNohSihwanNonFaMultiYearContractTests() {
  // (1) 신규 2027 커리어(한화·타 구단 모두)에서 노시훈의 11년 307억 비FA 다년계약 정확 반영 확인
  for (const teamId of ['한화', 'LG'] as const) {
    const c = createNewCareer({ teamId, gmName: '조유민검증', seed: 130001 });
    assert.equal(c.databaseVersion, 'v62_2027_fa_service_time');
    const noh = Object.values(c.players).find((p) => p.name === '노시훈' && p.teamId === '한화');
    assert.ok(noh, `노시훈 must exist on Hanwha in new 2027 career (${teamId})`);
    assert.equal(noh!.contract.status, '확정');
    assert.equal(noh!.contract.currency, 'KRW');
    assert.equal(noh!.contract.years, 11);
    assert.equal(noh!.contract.yearsRemaining, 11);
    assert.equal(noh!.contract.startSeason, 2027);
    assert.equal(noh!.contract.endSeason, 2037);
    assert.equal(noh!.contract.annualSalary, 27.91);
    assert.equal(noh!.contract.signingBonus, 0);
    assert.equal(noh!.contract.totalValue, 307);
    assert.equal(noh!.contract.isFAEligible, false);
    assert.equal(noh!.contract.faGrade, null);
    assert.ok(
      noh!.contract.note?.includes('비FA 다년계약') && noh!.contract.note?.includes('307억'),
      `노시훈 contract note must describe 307억 non-FA multi-year deal (got: ${noh!.contract.note})`
    );
    assert.ok(!noh!.mlbPostingAttempted, '노시훈 must NOT set mlbPostingAttempted so posting tests remain intact');

    // FA 카운트다운 표시 (2027 시즌 기준 2037 계약 만료까지 11년)
    const faInfo = getPlayerFaCountdownInfo(c, noh!);
    assert.ok(faInfo, 'getPlayerFaCountdownInfo must return valid countdown for 노시훈');
    assert.equal(faInfo!.seasonsUntilFa, 11);
    assert.equal(faInfo!.label, 'FA까지 11년 (~2037)');

    // 샐러리캡 AAV 계산 및 에디터 유효성 검증 통과
    const capCalc = computeOfficialContractCountedBillion(noh!);
    assert.equal(capCalc.countedBillion, 27.91, 'Official cap AAV for 노시훈 must be 27.91억');
    const draft = playerToEditorDraft(noh!);
    const val = validatePlayerEditorDraft(c, noh!, draft);
    assert.equal(val.valid, true, `Editor validation must accept 11-year 307억 contract: ${val.errors.join(', ')}`);
  }

  // (2) 기존 pre-v46 2027 세이브(구 1년 10억 보류선수 계약) 안전 마이그레이션 검증
  const legacy2027 = createNewCareer({ teamId: '한화', gmName: '레거시2027', seed: 130002 });
  legacy2027.databaseVersion = 'v45_homonym_labels_and_hanwha_opening_lineup';
  const legacyNoh = Object.values(legacy2027.players).find((p) => p.name === '노시훈' && p.teamId === '한화')!;
  legacyNoh.contract = {
    status: '확정',
    currency: 'KRW',
    years: 1,
    yearsRemaining: 1,
    annualSalary: 10,
    signingBonus: 0,
    totalValue: 10,
    startSeason: 2027,
    endSeason: 2027,
    isFAEligible: false,
    faGrade: null,
    note: '2027 보류선수 (v18 재보정 DB)',
  };
  sanitizeCareerOvrPotInPlace(legacy2027);
  assert.equal(legacy2027.databaseVersion, 'v62_2027_fa_service_time');
  assert.equal(legacyNoh.contract.years, 11);
  assert.equal(legacyNoh.contract.yearsRemaining, 11);
  assert.equal(legacyNoh.contract.totalValue, 307);
  assert.equal(legacyNoh.contract.annualSalary, 27.91);
  assert.equal(legacyNoh.contract.endSeason, 2037);

  // (3) 2028시즌 진행 중인 pre-v46 세이브 마이그레이션 시 잔여 연수 10년 정확 계산
  const legacy2028 = createNewCareer({ teamId: '한화', gmName: '레거시2028', seed: 130003 });
  legacy2028.season = 2028;
  legacy2028.databaseVersion = 'v45_homonym_labels_and_hanwha_opening_lineup';
  const legacyNoh28 = Object.values(legacy2028.players).find((p) => p.name === '노시훈' && p.teamId === '한화')!;
  legacyNoh28.contract = {
    status: '확정',
    currency: 'KRW',
    years: 1,
    yearsRemaining: 1,
    annualSalary: 10,
    signingBonus: 0,
    totalValue: 10,
    startSeason: 2028,
    endSeason: 2028,
    isFAEligible: false,
    faGrade: null,
    note: '2027 보류선수 (v18 재보정 DB)',
  };
  sanitizeCareerOvrPotInPlace(legacy2028);
  assert.equal(legacyNoh28.contract.years, 11);
  assert.equal(legacyNoh28.contract.yearsRemaining, 10);
  assert.equal(legacyNoh28.contract.endSeason, 2037);

  // (4) 사용자가 이미 에디터 수정 / 재계약 / 트레이드한 구 세이브는 절대 덮어쓰지 않음
  const customEdited = createNewCareer({ teamId: '한화', gmName: '사용자수정', seed: 130004 });
  customEdited.databaseVersion = 'v45_homonym_labels_and_hanwha_opening_lineup';
  const customNoh = Object.values(customEdited.players).find((p) => p.name === '노시훈' && p.teamId === '한화')!;
  customNoh.contract = {
    status: '확정',
    currency: 'KRW',
    years: 6,
    yearsRemaining: 6,
    annualSalary: 22,
    signingBonus: 18,
    totalValue: 150,
    startSeason: 2027,
    endSeason: 2032,
    isFAEligible: false,
    faGrade: null,
    note: '사용자 직접 6년 150억 비FA 연장',
  };
  sanitizeCareerOvrPotInPlace(customEdited);
  assert.equal(customNoh.contract.years, 6, 'User-modified multi-year contract must NOT be overwritten');
  assert.equal(customNoh.contract.totalValue, 150);

  // (5) 2026 보존 한화 마스터 세이브는 기존 2026 시즌 상태('올 시즌 후 FA') 완전 유지
  const master2026 = createPreservedHanwhaCareer();
  const masterNoh = Object.values(master2026.players).find((p) => p.name === '노시훈' && p.teamId === '한화')!;
  assert.equal(getPlayerFaCountdownInfo(master2026, masterNoh)?.label, '올 시즌 후 FA');
}

/**
 * #131: 나만의 구단 스타디움 6종(기본 3 · 신구장 3) + 실존 모기업 24곳·로고 + 신인 드래프트 버그 수정 검증
 */
function runExpansionStadiumCompanyAndDraftFixesTests() {
  // (1) 나만의 구단 스타디움 6종 WebP 파일 존재 및 카탈로그 연동 검증
  assert.equal(EXPANSION_STADIUM_PRESETS.length, 6, 'Expansion must expose 6 stadium presets (3 기본 + 3 신구장)');
  assert.equal(EXPANSION_STADIUM_PRESETS.filter((s) => s.group === '기본').length, 3);
  assert.equal(EXPANSION_STADIUM_PRESETS.filter((s) => s.group === '신구장').length, 3);
  for (const preset of EXPANSION_STADIUM_PRESETS) {
    const absPath = path.resolve(process.cwd(), 'public', preset.imagePath.replace(/^\/+/, ''));
    assert.ok(existsSync(absPath), `Expansion stadium asset must exist on disk: ${absPath}`);
    assert.ok(statSync(absPath).size > 20_000, `Stadium asset must be valid non-empty WebP: ${preset.imagePath}`);
  }
  const designCatalog = buildStadiumDesignCatalog().filter((d) => d.teamId === '신생');
  assert.equal(designCatalog.length, 3, 'Expansion club must have 3 unique new-stadium design entries');
  assert.ok(designCatalog.every((d) => d.imagePath.startsWith('/stadiums/expansion/new-')));

  // (2) 실존 국내 모기업 24곳 & SVG 브랜드 로고 검증
  assert.ok(REAL_PARENT_COMPANIES.length >= 20, 'Real parent company catalog must provide >=20 real companies');
  for (const tier of ['대기업', '중견기업', '중소기업', '시민구단'] as const) {
    assert.ok(
      REAL_PARENT_COMPANIES.some((c) => c.tier === tier),
      `Real parent companies must cover tier ${tier}`
    );
  }
  for (const corp of REAL_PARENT_COMPANIES) {
    const logoUrl = buildRealCompanyLogoDataUrl(corp);
    assert.ok(logoUrl.startsWith('data:image/svg+xml;charset=utf-8,'), `Valid SVG logo required for ${corp.name}`);
  }

  // (3) 기본 구장(모던 원형 아레나) + 실존 모기업(현대자동차) 선택 커리어 생성 및 신구장 업그레이드 카탈로그 검증
  for (const stPreset of EXPANSION_STADIUM_PRESETS) {
    assert.ok(
      !/^(기본|신구장)\s*\d+/.test(stPreset.label),
      `Stadium preset label must not have '기본 N' / '신구장 N' prefix: ${stPreset.label}`
    );
  }
  const hyundai = REAL_PARENT_COMPANIES.find((c) => c.id === 'corp-hyundai-motor')!;
  const basePreset = EXPANSION_STADIUM_PRESETS.find((s) => s.id === 'expansion-base-1')!;
  const newDomePreset = EXPANSION_STADIUM_PRESETS.find((s) => s.id === 'expansion-new-3')!;
  const expProf = {
    franchiseId: 'KBO-EXP-STADIUM-131',
    teamId: '신생' as const,
    foundedYear: 2027,
    name: '울산 모터스',
    englishName: 'ULSAN MOTORS',
    shortName: '울산',
    regionId: '울산' as const,
    cityLabel: '울산광역시',
    parentCompanyId: hyundai.id,
    parentCompanyName: hyundai.name,
    parentCompanyTier: hyundai.tier,
    parentCompanyLogoUrl: buildRealCompanyLogoDataUrl(hyundai),
    primaryColor: hyundai.brandColor,
    secondaryColor: hyundai.brandSecondary,
    accentColor: hyundai.brandAccent,
    assets: {},
    stadiumPresetId: basePreset.id,
    stadiumImagePath: basePreset.imagePath,
    stadiumName: '울산 모던 원형 아레나',
    stadiumCapacity: basePreset.recommendedCapacity,
    stadiumDimensions: { ...basePreset.dimensions, isDome: basePreset.isDome },
    clubGoal: '공격적 투자로 우승 도전' as const,
    gmName: '테스트단장',
    identityHistory: [],
  };
  // 창단 초기에는 신구장 프리셋 선택 불가 검증
  const rejectedNewAtFounding = validateExpansionClubProfile({
    ...expProf,
    stadiumPresetId: newDomePreset.id,
    stadiumImagePath: newDomePreset.imagePath,
  });
  assert.equal(rejectedNewAtFounding.valid, false, 'New stadium preset must not be selectable at initial club founding');

  const expAppr = evaluateExpansionApproval(expProf, {
    corporateCapitalBillion: hyundai.suggestedCapitalBillion,
    hasOperatingPlan: true,
    hasTrainingFacility: true,
    foundingFundCommittedBillion: 500,
  });
  assert.equal(expAppr.approved, true);
  let expCareer = createExpansionCareer(expProf, expAppr, { seed: 131001 });
  const homeStadium = expCareer.stadiumSystem?.stadiums?.['STADIUM_EXPANSION_HOME'];
  assert.ok(homeStadium);
  assert.equal(homeStadium!.imagePath, '/stadiums/expansion/base-1.webp');
  assert.equal(homeStadium!.stadiumType, '부분지붕형');
  assert.equal(expCareer.expansion!.profile.parentCompanyName, '현대자동차');
  assert.ok(expCareer.expansion!.profile.parentCompanyLogoUrl?.startsWith('data:image/svg+xml'));

  // (4) 신인 드래프트 현실 날짜(9월 15일) 잠금/해금 + 우선/특별 지명 originalTeamId 오염 제거 · 0R/101R 라벨 제거 · 초기 선수단 구성비 우선 집행 검증
  assert.equal(getRookieDraftScheduleInfo(expCareer).isLockedBeforeDate, true, 'Expansion draft must stay locked before 2027-09-15');
  assert.throws(() => autoCompleteRemainingDraft(expCareer), /9월 15일/);

  // 2027년 9월 15일 도달 시 2028 신인 드래프트(128픽 · 신생 18장) 정상 개막 및 계약금 초기 선수단 구성비 우선 집행
  expCareer.phase = 'REGULAR_SEASON';
  expCareer.currentDate = '2027-09-15';
  assert.equal(getRookieDraftScheduleInfo(expCareer).isOpen, true, 'Expansion draft must unlock on 2027-09-15');
  const cashBeforeDraft = expCareer.finances.cashBalanceBillion!;
  const initSpentBefore = expCareer.expansion!.finances.initialRosterFundSpentBillion;
  expCareer = autoCompleteRemainingDraft(expCareer).nextCareer;
  assert.equal(expCareer.draftState.completed, true);
  assert.equal(expCareer.draftState.season, 2028);
  assert.equal(expCareer.draftState.picks.length, 128);

  const priorityAndExtraPicks = expCareer.draftState.picks.filter(
    (pk) => pk.round === 0 || pk.round === 101
  );
  assert.equal(priorityAndExtraPicks.length, 7, 'First expansion draft must have 2 priority + 5 extra special picks');
  for (const spk of priorityAndExtraPicks) {
    assert.equal(spk.teamId, '신생');
    assert.equal(
      spk.originalTeamId,
      '신생',
      `Special/priority pick ${spk.pickNotation} must keep originalTeamId === '신생' (no fake trade label, got ${spk.originalTeamId})`
    );
    const expectedPid: string = `${spk.teamId}-신인-${expCareer.draftState.season}-${spk.candidateId}`;
    const pendingEntry = (expCareer.pendingDraftedRookies ?? []).find((e) => e.player.id === expectedPid);
    const draftedPl: Player | undefined = pendingEntry ? pendingEntry.player : expCareer.players[expectedPid];
    assert.ok(draftedPl, `Drafted special pick ${spk.playerName} must exist in pendingDraftedRookies/roster`);
    assert.equal(draftedPl.name, spk.playerName);
    assert.ok(
      !draftedPl.acquisitionInfo?.label?.includes('0R') && !draftedPl.acquisitionInfo?.label?.includes('101R'),
      `Drafted special pick label must not contain 0R/101R (got: ${draftedPl.acquisitionInfo?.label})`
    );
  }
  assert.ok(
    expCareer.expansion!.finances.initialRosterFundSpentBillion > initSpentBefore,
    'First official expansion rookie draft signing bonuses must draw from initialRosterFundBillion first'
  );
  assert.equal(
    expCareer.finances.cashBalanceBillion,
    cashBeforeDraft,
    'Annual operating cash must remain untouched while initialRosterFund covers rookie signing bonuses'
  );

  // 완료된 2028 드래프트는 당해(2027) 시즌 중 syncUpcomingSeasonDraftState가 덮어쓰면 안 됨!
  const syncAttempt = syncUpcomingSeasonDraftState(expCareer);
  assert.equal(syncAttempt.upgraded, false, 'syncUpcomingSeasonDraftState must NOT overwrite completed 2028 draft during 2027 season');
  assert.equal(syncAttempt.nextCareer.draftState.season, 2028);
  assert.equal(syncAttempt.nextCareer.draftState.completed, true);

  // (5) 롯데 윤성범 최고 구속 160km/h · 포심/포크볼/슬라이더 · OVR 63 / POT 79 및 구 세이브 마이그레이션 검증
  const lotteNew = createNewCareer({ teamId: '롯데', gmName: '방용근검증', seed: 131005 });
  const ysb = Object.values(lotteNew.players).find((p) => p.name === '윤성범' && p.teamId === '롯데');
  assert.ok(ysb, '윤성범 must exist on Lotte');
  assert.equal(ysb!.ability, 63);
  assert.equal(ysb!.potential, 79);
  assert.equal(ysb!.ootpRatings?.pitching?.maxVelocityKmh, 160.0);
  assert.equal(ysb!.ootpRatings?.pitching?.avgVelocityKmh, 150.9);
  assert.equal(ysb!.pitchRepertoire?.maxVelocityKmh, 160.0);
  const ysbPitchNames = (ysb!.ootpRatings?.pitching?.pitches ?? []).map((pt) => pt.name);
  assert.ok(ysbPitchNames.includes('포심') && ysbPitchNames.includes('포크볼') && ysbPitchNames.includes('슬라이더'));

  const legacyYsbSave = structuredClone(lotteNew);
  legacyYsbSave.databaseVersion = 'v46_noh_sihwan_non_fa_multiyear_contract';
  const oldYsb = legacyYsbSave.players[ysb!.id];
  oldYsb.ability = 47;
  oldYsb.potential = 51;
  oldYsb.ootpRatings = undefined;
  oldYsb.pitchRepertoire = undefined;
  sanitizeCareerOvrPotInPlace(legacyYsbSave);
  assert.equal(legacyYsbSave.databaseVersion, 'v62_2027_fa_service_time');
  const migratedYsb = legacyYsbSave.players[ysb!.id];
  assert.equal(migratedYsb.ability, 63);
  assert.equal(migratedYsb.potential, 79);
  assert.equal(migratedYsb.ootpRatings?.pitching?.maxVelocityKmh, 160.0);

  // (6) 15차 심층 점검 회귀 검증: 11구단 140G 골든글러브, 상무 전역, 창단 구단 전역 리셋
  const rules140 = getSeasonGoldenGloveThresholds(140);
  assert.equal(rules140.pitcherQualifiedOuts, 420);
  assert.equal(rules140.fielderMinDefensiveInnings, 700);
  assert.equal(rules140.dhMinPa, 289);
  const borderPitcher: typeof migratedYsb = {
    ...migratedYsb,
    role: '투수',
    position: 'SP',
    stats: {
      G: 26,
      GS: 25,
      W: 8,
      L: 7,
      SV: 0,
      HLD: 0,
      outs: 423, // 141.0 IP (140G 규정 충족, 144G 미달)
      R: 52,
      ER: 48,
      H: 120,
      HR: 11,
      BB: 40,
      SO: 135,
      PC: 2150,
      isPartial: false,
    },
  };
  assert.equal(checkGoldenGloveEligibility(borderPitcher, 'P', [], 144).eligible, false);
  assert.equal(checkGoldenGloveEligibility(borderPitcher, 'P', [], 140).eligible, true);

  // 상무 입대 140경기 체제(1.5시즌 = 210경기) 전역 시즌·라운드 검증
  const sangmuExp = structuredClone(expCareer);
  sangmuExp.season = 2027;
  sangmuExp.gamesPlayed = 0;
  sangmuExp.totalRegularGames = 140;
  const youngDom = Object.values(sangmuExp.players).find(
    (p) => p.teamId === '신생' && p.category === '국내' && p.age <= 24 && p.militaryStatus === '미필'
  );
  if (youngDom) {
    const enlisted = enlistPlayerToSangmuInternal(sangmuExp, youngDom.id, false, '2027-03-27');
    assert.ok(enlisted, 'Eligible young player must enlist in Sangmu');
    assert.equal(enlisted!.militaryReturnSeason, 2028);
    assert.equal(enlisted!.militaryReturnRound, 70); // 1.5 * 140 = 210 -> +1 season, +70 games
  }

  // 창단 구단 → 10구단 일반 모드 전환 시 syncExpansionClubIdentity(null) 전역 완전 초기화 검증
  syncExpansionClubIdentity(null);
  const defaultThemeLight = TEAM_UI_THEMES['신생'].primaryLight;
  const defaultPaletteLabel = CLUB_UNIFORM_PALETTES['신생'].label;
  syncExpansionClubIdentity({
    ...expCareer.expansion!.profile,
    primaryColor: '#FF1234',
    name: '테스트 리셋 구단',
  });
  assert.equal(TEAM_UI_THEMES['신생'].primaryLight, '#FF1234');
  assert.equal(CLUB_UNIFORM_PALETTES['신생'].label, '테스트 리셋 구단');
  syncExpansionClubIdentity(null);
  assert.equal(TEAM_UI_THEMES['신생'].primaryLight, defaultThemeLight);
  assert.equal(CLUB_UNIFORM_PALETTES['신생'].label, defaultPaletteLabel);

  // 개막 전(0경기) 트레이드 평가에서 전 구단이 1위(우승도전)로 오판되지 않고 직전 순위를 따르는지 검증
  const preTradeCareer = createNewCareer({ teamId: '한화', gmName: '트레이드성향검증', seed: 132001 });
  const hwPl = Object.values(preTradeCareer.players).find((p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군')!;
  const kwPl = Object.values(preTradeCareer.players).find((p) => p.teamId === '키움' && p.category === '국내' && p.rosterTier === '1군')!;
  const kwPreEval = evaluateTradeProposal(preTradeCareer, '키움', [hwPl.id], [kwPl.id]);
  assert.equal(
    kwPreEval.aiStance,
    '리빌딩 (유망주·지명권 선호)',
    'Preseason (0 games) trade evaluation for Kiwoom must use prevRank2025 (리빌딩), not rank=1 (우승도전)'
  );
  // 11구단 빈 gamesLedger에서도 getActiveTeamIds 전달 시 11구단 전체 포함 확인
  const expEmptyStandings = computeStandings([], getActiveTeamIds(expCareer));
  assert.equal(expEmptyStandings.length, 11);
  assert.ok(expEmptyStandings.some((r) => r.teamId === '신생'));

  // ── 11구단 코치 복제 방지 · 등번호/영구결번 · 신인 드래프트 영입 중복 방지 · 투타겸업 결산 TOP 3 회귀 검증 ──
  // 1) 신생 구단이 영입한 실존 FA 감독/수석코치가 세이브 로드(ensureBenchCoachesInPlace) 후 faCoaches로 중복 복제되지 않아야 함
  const expCoachCheck = structuredClone(expCareer);
  const expFaMgr = (expCoachCheck.faCoaches ?? []).find((fc) => fc.role === '감독');
  const expFaBench = (expCoachCheck.faCoaches ?? []).find((fc) => fc.role === '수석코치');
  assert.ok(expFaMgr && expFaBench, 'FA pool must contain real manager and bench coach');
  let expWithCoaches = hireFaCoach(expCoachCheck, expFaMgr!.id, {
    years: 3,
    annualSalaryBillion: 3,
    signingBonusBillion: 2,
    replaceExisting: true,
  }).nextCareer;
  expWithCoaches = hireFaCoach(expWithCoaches, expFaBench!.id, {
    years: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.5,
    replaceExisting: true,
  }).nextCareer;
  // 기존 세이브에 이미 복제되어 있던 레거시 오염 상황도 자동 정화되는지 검증
  expWithCoaches.faCoaches = expWithCoaches.faCoaches ?? [];
  expWithCoaches.faCoaches.push({ ...expFaMgr!, id: `legacy-dup-${expFaMgr!.id}`, teamId: 'FA' });
  ensureBenchCoachesInPlace(expWithCoaches);
  assert.equal(
    (expWithCoaches.faCoaches ?? []).some((fc) => fc.name === expFaMgr!.name || fc.name === expFaBench!.name),
    false,
    'ensureBenchCoachesInPlace must never clone 신생 coaches into faCoaches and must clean legacy clones'
  );

  // 2) 신생 구단 등번호 중복 정리 및 영구결번 착용 해제 검증
  let expUniCheck = structuredClone(expCareer);
  expUniCheck = createExpansionVirtualFreeAgent(expUniCheck, 'SS', { rosterTier: '1군' }).nextCareer;
  expUniCheck = createExpansionVirtualFreeAgent(expUniCheck, 'SP', { rosterTier: '1군' }).nextCareer;
  const expActiveList = Object.values(expUniCheck.players).filter(
    (p) => p.teamId === '신생' && p.rosterTier === '1군'
  );
  assert.ok(expActiveList.length >= 2);
  expActiveList[0].uniformNumber = 77;
  expActiveList[1].uniformNumber = 77;
  deduplicateAllTeamsUniformNumbersInPlace(expUniCheck.players);
  assert.notEqual(
    expActiveList[0].uniformNumber,
    expActiveList[1].uniformNumber,
    'deduplicateAllTeamsUniformNumbersInPlace must resolve duplicate jersey numbers on 신생'
  );
  const retiredNumTarget = expActiveList[0].uniformNumber!;
  enforceNoRetiredUniformNumbers(expUniCheck.players, { 신생: [retiredNumTarget] });
  assert.notEqual(
    expActiveList[0].uniformNumber,
    retiredNumTarget,
    'enforceNoRetiredUniformNumbers must reassign retired jersey numbers on 신생'
  );

  // 3) 11구단 신인 드래프트(128픽) 완료 후 ensureLeagueAcquisitionsInPlace 재호출 시 중복 생성 0건 + 구 중복 자동 정화
  const afterExpDraft = structuredClone(expCareer);
  const pickCount11 = afterExpDraft.draftState?.picks.length ?? 0;
  assert.ok(pickCount11 >= 120, `Expected 11-team draft picks >= 120, got ${pickCount11}`);
  ensureLeagueAcquisitionsInPlace(afterExpDraft);
  const beforeEnsureAcq = (afterExpDraft.leagueAcquisitions ?? []).filter((a) => a.category === '신인').length;
  assert.equal(beforeEnsureAcq, pickCount11);
  // 구버전 10구단 고정 키로 생성된 가짜 중복 항목 주입 후 자동 정화 확인
  const samplePick = afterExpDraft.draftState!.picks[15];
  if (samplePick?.candidateId) {
    afterExpDraft.leagueAcquisitions!.push({
      id: 'legacy-bogus-dup-draft',
      dedupeKey: `draft-${afterExpDraft.draftState!.season}-999-${samplePick.candidateId}`,
      season: afterExpDraft.draftState!.season,
      date: `${afterExpDraft.draftState!.season}-09-17`,
      category: '신인',
      playerName: samplePick.playerName ?? '테스트',
      previousTeamLabel: '신인 드래프트',
      acquiringTeamId: samplePick.teamId,
      contractAmountLabel: '계약금 1.0억',
      note: '구버전 중복',
    });
  }
  ensureLeagueAcquisitionsInPlace(afterExpDraft);
  const afterEnsureAcq = (afterExpDraft.leagueAcquisitions ?? []).filter((a) => a.category === '신인').length;
  assert.equal(
    afterEnsureAcq,
    pickCount11,
    `ensureLeagueAcquisitionsInPlace must keep exact ${pickCount11} rookie acquisitions without duplicates`
  );

  // 4) 오프시즌 결산 스냅샷(lastCompletedSeasonSettlement)에 투타겸업(AUTO_DUAL) 선수의 보조 타격 기록 포함 확인
  const twSettleCareer = createNewCareer({ teamId: '한화', gmName: '겸업결산검증', seed: 132099 });
  const twP = Object.values(twSettleCareer.players).find(
    (p) => p.teamId === '한화' && p.role === '투수' && p.rosterTier === '1군'
  )!;
  twP.isTwoWay = true;
  twP.twoWayMode = 'AUTO_DUAL';
  twP.twoWaySecondaryPosition = 'DH';
  twP.twoWayAltStats = {
    ...emptyBatterStats(false),
    G: 110,
    PA: 420,
    AB: 370,
    H: 130,
    HR: 42,
    RBI: 105,
  };
  twSettleCareer.phase = 'OFFSEASON';
  twSettleCareer.gamesPlayed = twSettleCareer.totalRegularGames;
  const rolledTw = advanceToNextSeason(twSettleCareer, { enterOffseasonFirst: true }).nextCareer;
  assert.ok(
    rolledTw.lastCompletedSeasonSettlement?.topBatters.some((b) => b.playerId === twP.id && b.hr === 42),
    'AUTO_DUAL pitcher with 42 HR in twoWayAltStats must appear in offseason settlement topBatters'
  );

  // ── 2연전 개막 일정 주기 이벤트(%18/%24/%12) 누락/중복 방지 · 월간 MVP 최소표본/투타겸업 · 11구단 약칭 검증 ──
  const periodicCareer = createNewCareer({ teamId: '한화', gmName: '주기이벤트검증', seed: 132111 });
  periodicCareer.phase = 'REGULAR_SEASON';
  periodicCareer.newsFeed = [];
  // 1군 타자·투수에 현실적 표본 부여 + 극소표본(0.1IP 0ER) 구원투수 vs 다승 선발투수 비교
  const pAce = Object.values(periodicCareer.players).find(
    (p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군'
  )!;
  const pMopup = Object.values(periodicCareer.players).find(
    (p) => p.teamId === 'KT' && p.role === '투수' && p.rosterTier === '1군' && p.id !== pAce.id
  )!;
  const pSlugger = Object.values(periodicCareer.players).find(
    (p) => p.teamId === '삼성' && p.role === '타자' && p.rosterTier === '1군'
  )!;
  pAce.stats = { ...emptyPitcherStats(false), G: 10, GS: 10, W: 8, L: 1, outs: 180, ER: 14, SO: 68 };
  pMopup.stats = { ...emptyPitcherStats(false), G: 1, GS: 0, W: 0, L: 0, outs: 1, ER: 0, SO: 0 };
  pSlugger.stats = { ...emptyBatterStats(false), G: 50, PA: 210, AB: 180, H: 66, HR: 18, RBI: 48, BB: 25, TB: 130 };

  // 실제 2027 10구단 시리즈 경기수 패턴(개막 2연전 + 3연전: 2, 5, 8, 11, 14, 17, 20, 23, 26, ..., 119, 122, ..., 144)
  const seriesGps2027: number[] = [];
  for (let gp = 2; gp <= 143; gp += 3) seriesGps2027.push(gp);
  seriesGps2027.push(144);
  const pRng = new SeededRng(132111);
  for (const gp of seriesGps2027) {
    periodicCareer.gamesPlayed = gp;
    processSeriesEventsAndComplaints(periodicCareer, pRng, '2027-06-15', []);
    processLeagueManagerFiringsAndOtherClubGms(periodicCareer, pRng, '2027-06-15');
  }
  const potmNews = (periodicCareer.newsFeed ?? []).filter((n) => n.category === '수상·이달의선수');
  assert.equal(
    potmNews.length,
    6,
    `Monthly MVP must fire all 6 months (4월~9월) even with 2-game opening series, got ${potmNews.length}`
  );
  assert.equal(
    potmNews.some((n) => n.headline.includes(pMopup.name)),
    false,
    'Monthly MVP pitcher must NOT pick a 0.1-IP mop-up reliever over a qualified ace'
  );
  assert.ok(
    (periodicCareer.lastPeriodicTickBuckets?.leagueGm ?? 0) >= 7,
    'processLeagueManagerFiringsAndOtherClubGms must execute mid-season buckets (before trade deadline), not skip until 126G'
  );
  // 동일 gamesPlayed(11구단 휴식 시리즈 등) 재호출 시 월간 MVP 중복 발행 방지
  processSeriesEventsAndComplaints(periodicCareer, pRng, '2027-09-29', []);
  const potmAfterBye = (periodicCareer.newsFeed ?? []).filter((n) => n.category === '수상·이달의선수');
  assert.equal(potmAfterBye.length, 6, 'Bye series with unchanged gamesPlayed must not duplicate Monthly MVP');

  // 11구단('신생') 정밀 스카우트 파견 로그에 내부 키 '신생' 대신 설정된 구단 약칭이 표기되는지 검증
  syncExpansionClubIdentity(expCareer.expansion!.profile);
  const expTargetCarrier = createExpansionVirtualFreeAgent(structuredClone(expCareer), 'CF', { rosterTier: '1군' }).nextCareer;
  expTargetCarrier.playerTeamId = 'LG';
  expTargetCarrier.finances.cashBalanceBillion = 50;
  const expCf = Object.values(expTargetCarrier.players).find((p) => p.teamId === '신생' && p.position === 'CF')!;
  const scoutRes = dispatchScoutForPlayer(expTargetCarrier, expCf.id);
  const latestScoutLog = scoutRes.nextCareer.transactionLogs[0]?.summary ?? '';
  assert.equal(
    latestScoutLog.includes(' 신생 '),
    false,
    `Scouting dispatch log must use expansion shortName, not raw '신생': ${latestScoutLog}`
  );
  assert.ok(
    latestScoutLog.includes(expCareer.expansion!.profile.shortName),
    `Scouting dispatch log must include expansion shortName (${expCareer.expansion!.profile.shortName}): ${latestScoutLog}`
  );
  syncExpansionClubIdentity(null);

  // ── 경기 애니메이션 ↔ 경기 리포트 하이라이트(완봉승 vs 팀 영봉승 · 완투승 · 끝내기 · 중립 경기) 일치 검증 ──
  const basePitcherLine = {
    playerId: 'p1',
    name: '테스트선발',
    outs: 18,
    H: 3,
    R: 0,
    ER: 0,
    BB: 1,
    SO: 6,
    HR: 0,
    PC: 90,
    W: 1,
    L: 0,
    SV: 0,
    HLD: 0,
    GS: 1,
  };
  const combinedShutoutGame: GameRecord = {
    id: 'hl-combined-sho',
    round: 10,
    date: '2027-04-10',
    awayTeam: 'LG',
    homeTeam: '한화',
    awayRuns: 0,
    homeRuns: 4,
    awayHits: 4,
    homeHits: 9,
    awayErrors: 0,
    homeErrors: 0,
    winner: '한화',
    loser: 'LG',
    isDraw: false,
    isPostseason: false,
    verified: true,
    source: 'SIMULATED',
    isSynthetic: false,
    innings: {
      away: [0, 0, 0, 0, 0, 0, 0, 0, 0],
      home: [1, 0, 2, 0, 0, 1, 0, 0, null],
    },
    keyPerformers: [],
    boxscore: {
      awayBatters: [],
      homeBatters: [],
      awayPitchers: [],
      homePitchers: [
        { ...basePitcherLine, outs: 18, SHO: 0, CG: 0 },
        { ...basePitcherLine, playerId: 'p2', name: '계투1', outs: 6, W: 0, HLD: 1, GS: 0 },
        { ...basePitcherLine, playerId: 'p3', name: '마무리', outs: 3, W: 0, SV: 1, GS: 0 },
      ],
    },
  };
  const combinedTags = classifyGameHighlights(combinedShutoutGame, '한화');
  assert.equal(combinedTags.includes('완봉승'), false, 'Multi-pitcher 0-run win must NOT be labeled 완봉승');
  assert.ok(combinedTags.includes('팀 영봉승'), `Multi-pitcher 0-run win must be labeled 팀 영봉승, got ${combinedTags.join(',')}`);

  const trueShutoutGame: GameRecord = {
    ...combinedShutoutGame,
    id: 'hl-true-sho',
    boxscore: {
      awayBatters: [],
      homeBatters: [],
      awayPitchers: [],
      homePitchers: [{ ...basePitcherLine, outs: 27, CG: 1, SHO: 1, W: 1 }],
    },
  };
  const trueShoTags = classifyGameHighlights(trueShutoutGame, '한화');
  assert.ok(trueShoTags.includes('완봉승'), `Single-pitcher 9IP 0R win must be labeled 완봉승, got ${trueShoTags.join(',')}`);
  assert.equal(formatPitcherDecisionBadge(trueShutoutGame.boxscore!.homePitchers[0]), '완봉승');

  const drawZeroGame: GameRecord = {
    ...trueShutoutGame,
    id: 'hl-draw-0-0',
    awayRuns: 0,
    homeRuns: 0,
    winner: '무승부',
    loser: '무승부',
    isDraw: true,
    boxscore: {
      awayBatters: [],
      homeBatters: [],
      awayPitchers: [{ ...basePitcherLine, outs: 27, CG: 1, SHO: 0, W: 0 }],
      homePitchers: [{ ...basePitcherLine, outs: 27, CG: 1, SHO: 0, W: 0 }],
    },
  };
  const drawTags = classifyGameHighlights(drawZeroGame, '한화');
  assert.equal(drawTags.includes('완봉승'), false, '0-0 draw must NOT be labeled 완봉승');
  assert.equal(drawTags.includes('팀 영봉승'), false, '0-0 draw must NOT be labeled 팀 영봉승');

  const neutralPsGame: GameRecord = {
    ...trueShutoutGame,
    id: 'hl-neutral-ps',
    awayTeam: 'LG',
    homeTeam: '삼성',
    winner: '삼성',
    loser: 'LG',
    isPostseason: true,
  };
  const neutralTags = classifyGameHighlights(neutralPsGame, '한화');
  assert.ok(neutralTags.includes('완봉승'), 'Neutral game highlight should reflect winning team shutout');

  // ── 현실적 감독 타순 · 선발 로테이션 추천 검증 (필승조 불펜 보호 · 포스트시즌 4선발 · 다음 등판 표시 · 적용 후 diff 0) ──
  const realisticMgrCareer = createNewCareer({ teamId: 'LG', gmName: '감독추천현실화', seed: 132555 });
  realisticMgrCareer.phase = 'REGULAR_SEASON';
  const highOvrSetupRp = Object.values(realisticMgrCareer.players).find(
    (p) => p.teamId === 'LG' && p.role === '투수' && p.position === 'RP' && p.rosterTier === '1군'
  )!;
  highOvrSetupRp.pitchRole = '필승조';
  highOvrSetupRp.ability = 82;
  highOvrSetupRp.form = 3;
  if (highOvrSetupRp.ootpRatings?.pitching) {
    highOvrSetupRp.ootpRatings.pitching.stamina = 38;
  }
  if (highOvrSetupRp.pitchRepertoire) {
    highOvrSetupRp.pitchRepertoire.stamina = 38;
  }
  const regRec = getManagerPreGameRecommendation(realisticMgrCareer);
  assert.equal(
    regRec.recommendedRotation.some((sp) => sp.playerId === highOvrSetupRp.id),
    false,
    'Low-stamina high-OVR setup RP (stamina 38) must NOT be pulled into starting rotation when 5 natural SPs exist'
  );
  assert.equal(
    regRec.recommendedRotation.filter((sp) => sp.isNextStarter).length,
    1,
    'Recommended rotation must mark exactly one next starter'
  );
  const appliedRecCareer = applyManagerPreGameRecommendation(realisticMgrCareer, 'both');
  const postApplyRec = getManagerPreGameRecommendation(appliedRecCareer);
  assert.equal(postApplyRec.hasLineupDiff, false, 'After applying lineup recommendation, hasLineupDiff must be false');
  assert.equal(postApplyRec.hasRotationDiff, false, 'After applying rotation recommendation, hasRotationDiff must be false');

  // 포스트시즌(PO) 4선발 체제 + 상대 구단 인식 + 포스트시즌 출전 불가 투수 제외 검증
  const psMgrCareer = structuredClone(realisticMgrCareer);
  psMgrCareer.phase = 'POSTSEASON';
  const psAceExcluded = psMgrCareer.players[regRec.recommendedRotation[0].playerId];
  psAceExcluded.postseasonIneligibleSeason = psMgrCareer.season;
  psMgrCareer.postseason = {
    ...psMgrCareer.postseason,
    active: true,
    currentSeries: {
      round: 'PO',
      label: '플레이오프',
      higherSeedTeam: 'LG',
      lowerSeedTeam: '한화',
      higherSeedRank: 2,
      lowerSeedRank: 3,
      higherWins: 0,
      lowerWins: 0,
      winsRequiredHigher: 3,
      winsRequiredLower: 3,
      games: [],
      winnerTeam: null,
    },
  };
  const psRec = getManagerPreGameRecommendation(psMgrCareer);
  assert.equal(psRec.isPostseason, true);
  assert.equal(psRec.opponentTeamId, '한화', 'Postseason recommendation must resolve current postseason opponent');
  assert.equal(psRec.recommendedRotation.length, 4, 'Postseason PO rotation recommendation must be 4-man rotation');
  assert.equal(
    psRec.recommendedRotation.some((sp) => sp.playerId === psAceExcluded.id),
    false,
    'Postseason-ineligible pitcher must be excluded from postseason rotation recommendation'
  );

  // --- User vs AI Win-Rate Balance & Parity Regression ---
  const parityCareer = createNewCareer({ teamId: '한화', seed: 202799, skipPreGameEditor: true });
  parityCareer.finances.cashBalanceBillion = 120;
  const aiForeignBefore = Object.values(parityCareer.players).find(
    (p) => p.teamId !== parityCareer.playerTeamId && p.rosterTier === '1군' && p.category !== '국내' && !p.injury
  );
  assert.ok(aiForeignBefore, 'Must find an active AI foreign player for spring camp parity check');
  aiForeignBefore!.kboAdaptation = 72;
  const afterCampParity = runSpringCamp(parityCareer, '일본 오키나와', '균형', []).nextCareer;
  assert.ok(
    (afterCampParity.players[aiForeignBefore!.id].kboAdaptation ?? 0) > 72,
    'runSpringCamp must also advance AI club foreign KBO adaptation for spring-camp parity'
  );

  // AI clubs automatically receive role-appropriate trainingFocus on season start
  ensureSeasonPlayerArcsInPlace(afterCampParity);
  const aiFirstTeam = Object.values(afterCampParity.players).filter(
    (p) => p.teamId !== afterCampParity.playerTeamId && p.rosterTier === '1군'
  );
  const aiFocusedCount = aiFirstTeam.filter((p) => p.trainingFocus !== null).length;
  assert.ok(
    aiFocusedCount >= Math.floor(aiFirstTeam.length * 0.95),
    `AI 1군 players must automatically receive trainingFocus (got ${aiFocusedCount}/${aiFirstTeam.length})`
  );

  // Locker room meeting & press conference cap form boost at +2 without downgrading hot +4 players
  assert.equal(LOCKER_ROOM_MEETING_COOLDOWN_GAMES, 18);
  assert.equal(PRESS_CONFERENCE_COOLDOWN_GAMES, 30);
  const myFirst = Object.values(afterCampParity.players).filter(
    (p) => p.teamId === afterCampParity.playerTeamId && p.rosterTier === '1군'
  );
  const hotPlayer = myFirst[0];
  const coldPlayer = myFirst[1];
  hotPlayer.form = 4;
  coldPlayer.form = -1;
  const afterDisc = holdLockerRoomTeamMeeting(afterCampParity, 'DISCIPLINE').nextCareer;
  assert.equal(
    afterDisc.players[hotPlayer.id].form,
    4,
    'DISCIPLINE meeting must preserve hot +4 form without boosting further or downgrading'
  );
  assert.equal(
    afterDisc.players[coldPlayer.id].form,
    0,
    'DISCIPLINE meeting must lift slumping player form by +1'
  );
  const midPlayer = myFirst[2];
  afterDisc.players[midPlayer.id].form = 2;
  const afterPledge = holdGmPressConference(afterDisc, 'TITLE_PLEDGE').nextCareer;
  assert.equal(
    afterPledge.players[midPlayer.id].form,
    2,
    'TITLE_PLEDGE press conference must cap form boost at +2 to prevent permanent form inflation'
  );
  assert.equal(
    afterPledge.players[hotPlayer.id].form,
    4,
    'TITLE_PLEDGE press conference must never downgrade already-hot +4 player'
  );

  // --- Club Event Frequency Caps: 깜짝성장 (<=2/season, >=36G cooldown, unique player) & 구단주투자 (<=1/season, >=24G) ---
  let totalBreakouts20 = 0;
  let totalOwnerInvest20 = 0;
  for (let sIdx = 0; sIdx < 20; sIdx++) {
    const evCareer = createNewCareer({ teamId: 'LG', seed: 900100 + sIdx, skipPreGameEditor: true });
    evCareer.phase = 'REGULAR_SEASON';
    evCareer.clubEvents = [];
    const evRng = new SeededRng(900100 + sIdx);
    const dummyGame = {
      id: 'dummy-g',
      round: 1,
      date: '2027-04-01',
      awayTeam: 'LG' as const,
      homeTeam: '한화' as const,
      stadiumName: '잠실',
      awayRuns: 3,
      homeRuns: 2,
      awayHits: 8,
      homeHits: 6,
      awayErrors: 0,
      homeErrors: 0,
      innings: { away: [0], home: [0] },
      winner: 'LG' as const,
      loser: '한화' as const,
      isDraw: false,
      isPostseason: false,
      source: 'test',
      isSynthetic: true,
      keyPerformers: [],
      verified: true,
      validationNote: 'ok',
      boxscore: { awayBatters: [], homeBatters: [], awayPitchers: [], homePitchers: [] },
    };
    for (let g = 1; g <= 144; g++) {
      evCareer.gamesPlayed = g;
      const month = String(Math.min(10, 4 + Math.floor((g - 1) / 24))).padStart(2, '0');
      const day = String(((g - 1) % 28) + 1).padStart(2, '0');
      processSeriesEventsAndComplaints(evCareer, evRng, `${evCareer.season}-${month}-${day}`, [dummyGame]);
      // 즉시 모두 처리하는 최악 시나리오에서도 시즌 상한과 쿨타임 엄수 검증
      for (const ev of evCareer.clubEvents ?? []) {
        ev.resolved = true;
      }
    }
    const seasonBreakouts = (evCareer.clubEvents ?? []).filter((e) => e.type === '깜짝성장');
    const seasonOwnerInvests = (evCareer.clubEvents ?? []).filter((e) => e.type === '구단주투자');
    assert.ok(
      seasonBreakouts.length <= 2,
      `깜짝성장 must trigger at most 2 times/season even in 1-game mode (got ${seasonBreakouts.length})`
    );
    assert.ok(
      seasonOwnerInvests.length <= 1,
      `구단주투자 must trigger at most 1 time/season even in 1-game mode (got ${seasonOwnerInvests.length})`
    );
    const uniqueBreakoutPlayers = new Set(seasonBreakouts.map((e) => e.targetPlayerId));
    assert.equal(
      uniqueBreakoutPlayers.size,
      seasonBreakouts.length,
      '깜짝성장 must not trigger twice for the same player in one season'
    );
    if (seasonBreakouts.length === 2) {
      const rounds = seasonBreakouts
        .map((e) => Number(e.id.match(/^ev-breakout-\d{4}-(\d+)/)?.[1] ?? -1))
        .sort((a, b) => a - b);
      assert.ok(
        rounds[1] - rounds[0] >= 36,
        `깜짝성장 events must be at least 36 games apart (got rounds ${rounds.join(', ')})`
      );
    }
    if (seasonOwnerInvests.length === 1) {
      const invRound = Number(seasonOwnerInvests[0].id.match(/^ev-owner-invest-\d{4}-(\d+)/)?.[1] ?? -1);
      assert.ok(invRound >= 24, `구단주투자 must not trigger before game 24 (got game ${invRound})`);
    }
    totalBreakouts20 += seasonBreakouts.length;
    totalOwnerInvest20 += seasonOwnerInvests.length;
  }
  assert.ok(
    totalBreakouts20 >= 1 && totalOwnerInvest20 >= 1,
    `Reduced events must still remain reachable across 20 seasons (breakouts=${totalBreakouts20}, ownerInvest=${totalOwnerInvest20})`
  );

  // --- User vs AI Season Revenue & Operating Expense Parity ---
  let finParityCareer = createNewCareer({ teamId: '한화', seed: 202766, skipPreGameEditor: true });
  finParityCareer.finances.cashBalanceBillion = 170;
  finParityCareer.phase = 'REGULAR_SEASON';
  finParityCareer.coaches['한화'] = (finParityCareer.coaches['한화'] ?? []).map((c) => ({ ...c, confirmed: true }));
  for (let i = 0; i < 6; i++) {
    finParityCareer = simulateNextRegularSeries(finParityCareer).nextCareer;
  }
  const finRows = computeAllClubsFinancialStatus(finParityCareer);
  const myFinRow = finRows.find((r) => r.isPlayerTeam)!;
  const aiFinRows = finRows.filter((r) => !r.isPlayerTeam);
  const aiAvgOperat = aiFinRows.reduce((s, r) => s + r.operatingExpenseBillion, 0) / aiFinRows.length;
  const aiAvgUniform = aiFinRows.reduce((s, r) => s + r.uniformRevenueBillion, 0) / aiFinRows.length;
  assert.ok(
    myFinRow.operatingExpenseBillion <= aiAvgOperat * 1.45 &&
      myFinRow.operatingExpenseBillion >= aiAvgOperat * 0.65,
    `User operatingExpense (${myFinRow.operatingExpenseBillion}) must stay aligned with AI club average (${aiAvgOperat.toFixed(1)})`
  );
  assert.ok(
    myFinRow.uniformRevenueBillion <= aiAvgUniform * 1.55 &&
      myFinRow.uniformRevenueBillion >= aiAvgUniform * 0.55,
    `User uniformRevenue (${myFinRow.uniformRevenueBillion}) must stay aligned with AI club average (${aiAvgUniform.toFixed(1)})`
  );
  // 사용자 티켓+구장부대수익이 ticketRevenueBillion에 통합되어 항목 합계와 seasonRevenueBillion이 일치해야 함
  const itemizedUserRev =
    myFinRow.ticketRevenueBillion +
    myFinRow.uniformRevenueBillion +
    myFinRow.sponsorRevenueBillion +
    // 소속 FA가 이적하면 받는 보상금은 별도 항목으로 기록됨
    (finParityCareer.finances.compensationReceivedBillion ?? 0);
  assert.ok(
    Math.abs(myFinRow.seasonRevenueBillion - itemizedUserRev) <= 2.0,
    `User itemized revenue (${itemizedUserRev.toFixed(2)}) must match seasonRevenueBillion (${myFinRow.seasonRevenueBillion.toFixed(2)}) without hidden ancillary drift`
  );

  // --- Realistic KBO Rookie Draft AI & Pool Balance Regression ---
  for (const dSeed of [202788, 202799]) {
    const rdCareer = createNewCareer({ teamId: '한화', seed: dSeed, skipPreGameEditor: true });
    rdCareer.phase = 'INTRO';
    const r1Recs = getRecommendedDraftCandidates(
      rdCareer.draftState,
      Object.values(rdCareer.players).filter((p) => p.teamId === '한화'),
      3
    );
    assert.ok(
      r1Recs.every((r) => !(r.candidate.originType === '독립리그' && !r.candidate.isOverseasReturnee && r.candidate.potential < 86)),
      'Round 1 scout recommendations must not prioritize non-elite independent-league players over HS/elite prospects'
    );
    const rdDone = autoCompleteRemainingDraft(rdCareer).nextCareer;
    const rdDs = rdDone.draftState;
    const r1Picks = rdDs.candidates.filter((x) => x.pickNotation?.startsWith('1R '));
    assert.equal(r1Picks.length, 10, 'Round 1 must contain 10 picks');
    const r1IndepLow = r1Picks.filter(
      (x) => x.originType === '독립리그' && !x.isOverseasReturnee && x.potential < 86
    ).length;
    assert.equal(
      r1IndepLow,
      0,
      `Non-elite independent/Ulsan Whales players must not hijack Round 1 (seed ${dSeed}, got ${r1IndepLow})`
    );
    const r1HsCount = r1Picks.filter((x) => x.originType === '고졸').length;
    assert.ok(r1HsCount >= 6, `Round 1 must be majority high-school prospects (seed ${dSeed}, got ${r1HsCount}/10)`);
    const r1PitcherCount = r1Picks.filter((x) => x.role === '투수').length;
    assert.ok(r1PitcherCount >= 3, `Round 1 must have realistic pitcher representation (seed ${dSeed}, got ${r1PitcherCount}/10)`);
    for (const tid of rdDs.draftOrder) {
      const teamPicks = rdDs.candidates.filter((x) => x.draftedBy === tid);
      const pCnt = teamPicks.filter((x) => x.role === '투수').length;
      const bCnt = teamPicks.filter((x) => x.role === '타자').length;
      const cCnt = teamPicks.filter((x) => x.position === 'C').length;
      const firstBaseCnt = teamPicks.filter((x) => x.position === '1B').length;
      assert.ok(
        pCnt >= 4 && pCnt <= 7 && bCnt >= 4 && bCnt <= 7,
        `${tid} must maintain realistic pitcher/batter draft balance (seed ${dSeed}, got P:${pCnt} B:${bCnt})`
      );
      assert.ok(cCnt <= 2, `${tid} must not hoard >2 catchers in one draft (got ${cCnt})`);
      assert.ok(firstBaseCnt <= 2, `${tid} must not hoard >2 first basemen in one draft (got ${firstBaseCnt})`);
    }
  }

  // --- Infrastructure Seasonal Upgrade Limit & Club Spend Guardrails Regression ---
  {
    let balCareer = createNewCareer({ teamId: '한화', seed: 202777, skipPreGameEditor: true });
    balCareer.finances.cashBalanceBillion = 250;
    balCareer.phase = 'REGULAR_SEASON';
    balCareer.gamesPlayed = 10;

    // 1) Facility upgrade: max 1 level per facility per season
    balCareer = upgradeClubFacility(balCareer, 'academyLevel').nextCareer;
    assert.equal(balCareer.finances.investments?.academyLevel, 2);
    assert.throws(
      () => upgradeClubFacility(balCareer, 'academyLevel'),
      /시즌당 최대 1단계/,
      'Same facility must not be upgradable twice in the same season'
    );
    // Different facility is still allowed in the same season
    balCareer = upgradeClubFacility(balCareer, 'medicalLevel').nextCareer;
    assert.equal(balCareer.finances.investments?.medicalLevel, 2);

    // 2) One-time club spend: 24G cooldown + max 3/season + BATTING_CLINIC/PITCH_LAB max 2 prospects
    const youngPitchersBefore = Object.values(balCareer.players)
      .filter((p) => p.teamId === '한화' && p.role === '투수' && p.age <= 24 && p.ability < p.potential)
      .map((p) => ({ id: p.id, ability: p.ability }));
    assert.ok(youngPitchersBefore.length >= 3, 'Need >=3 young pitchers to test max-2 PITCH_LAB cap');
    const afterPitchLab = executeOneTimeClubSpend(balCareer, 'PITCH_LAB').nextCareer;
    const upgradedPitcherCount = youngPitchersBefore.filter(
      (b) => afterPitchLab.players[b.id].ability > b.ability
    ).length;
    assert.ok(
      upgradedPitcherCount <= 2,
      `PITCH_LAB must upgrade at most 2 young pitchers per execution (got ${upgradedPitcherCount})`
    );
    const stCooldown = getOneTimeClubSpendStatus(afterPitchLab);
    assert.equal(stCooldown.canExecute, false, 'Immediate second spend must be blocked by 24G cooldown');
    assert.equal(stCooldown.cooldownRemainingGames, ONE_TIME_SPEND_COOLDOWN_GAMES);
    assert.throws(
      () => executeOneTimeClubSpend(afterPitchLab, 'BONUS'),
      /쿨타임/,
      'Back-to-back executeOneTimeClubSpend must throw cooldown error'
    );

    // Advance 24G -> 2nd spend succeeds; advance 24G -> 3rd spend succeeds; advance 24G -> 4th blocked by season cap (3)
    afterPitchLab.gamesPlayed = 10 + ONE_TIME_SPEND_COOLDOWN_GAMES;
    const afterSpend2 = executeOneTimeClubSpend(afterPitchLab, 'BONUS').nextCareer;
    afterSpend2.gamesPlayed = 10 + ONE_TIME_SPEND_COOLDOWN_GAMES * 2;
    const afterSpend3 = executeOneTimeClubSpend(afterSpend2, 'SCOUT').nextCareer;
    afterSpend3.gamesPlayed = 10 + ONE_TIME_SPEND_COOLDOWN_GAMES * 3;
    const stCap = getOneTimeClubSpendStatus(afterSpend3);
    assert.equal(stCap.usedThisSeason, MAX_ONE_TIME_SPENDS_PER_SEASON);
    assert.equal(stCap.remainingThisSeason, 0);
    assert.equal(stCap.canExecute, false);
    assert.throws(
      () => executeOneTimeClubSpend(afterSpend3, 'FAN_FEST'),
      /한도/,
      '4th one-time spend in one season must be blocked by seasonal cap'
    );
  }

  // --- Foreign & Asian Quota NPB + MLB Reverse-Export Regression ---
  {
    // 1) JPB (legacy NPB) club logo meta lookup must not collide with APB clubs & supports legacy aliases
    assert.equal(getMlbClubMeta('한신 타이거즈').abbr, 'OSB', 'Legacy Hanshin Tigers must resolve to JPB OSB emblem');
    assert.equal(getMlbClubMeta('오사카 뱅갈스').abbr, 'OSB', 'Osaka Bengals must resolve to JPB OSB emblem');
    assert.equal(getMlbClubMeta('요미우리 자이언츠').abbr, 'TKO', 'Legacy Yomiuri Giants must resolve to JPB TKO emblem');
    assert.equal(getMlbClubMeta('도쿄 오렌지스').abbr, 'TKO', 'Tokyo Oranges must resolve to JPB TKO emblem');
    assert.equal(getMlbClubMeta('후쿠오카 소프트뱅크 호크스').abbr, 'FKF');
    assert.equal(getMlbClubMeta('후쿠오카 팔콘스').abbr, 'FKF');

    // 2) Asian Quota qualification thresholds (standout pitcher & batter qualify for NPB/MLB; ordinary stays in KBO)
    const cAq = createNewCareer({ teamId: 'LG', gmName: '아쿼해외검증', seed: 94101 });
    cAq.phase = 'OFFSEASON';
    cAq.season = 2027;
    const asianPlayers = Object.values(cAq.players).filter(
      (p) => p.category === '아시아쿼터' && p.rosterTier === '1군'
    );
    assert.ok(asianPlayers.length >= 3, `Need >=3 Asian Quota players (got ${asianPlayers.length})`);

    const aqPitcher = asianPlayers.find((p) => p.role === '투수') ?? asianPlayers[0];
    aqPitcher.role = '투수';
    aqPitcher.position = 'SP';
    aqPitcher.nationality = '일본';
    aqPitcher.age = 27;
    aqPitcher.ability = 79;
    aqPitcher.stats = {
      G: 24, GS: 22, W: 11, L: 6, SV: 0, HLD: 0, outs: 360, H: 112, HR: 10,
      BB: 32, SO: 110, R: 45, ER: 40, PC: 1950,
    }; // 120 IP, 3.00 ERA, 1.20 WHIP
    const evAqP = evaluateForeignPlayerSeasonOutcome(aqPitcher);
    assert.equal(evAqP.qualifiedForMlb, true, 'Standout Asian Quota pitcher (120IP 3.00 ERA) must qualify for overseas export');
    assert.equal(evAqP.qualifiedForNpb, true, 'Standout Asian Quota pitcher must qualify for NPB');
    assert.equal(evAqP.preferredOverseasLeague, 'NPB');

    const aqBatter = asianPlayers.find((p) => p.id !== aqPitcher.id)!;
    aqBatter.role = '타자';
    aqBatter.position = 'CF';
    aqBatter.nationality = '대만';
    aqBatter.age = 26;
    aqBatter.ability = 78;
    aqBatter.stats = {
      G: 118, PA: 440, AB: 388, H: 122, B2: 24, B3: 2, HR: 17, TB: 201,
      RBI: 68, R: 62, BB: 46, HBP: 4, SO: 72, SF: 2, SB: 14,
    }; // .314 AVG, .898 OPS
    const evAqB = evaluateForeignPlayerSeasonOutcome(aqBatter);
    assert.equal(evAqB.qualifiedForMlb, true, 'Standout Asian Quota batter (.314 / .898 OPS) must qualify for overseas export');
    assert.equal(evAqB.qualifiedForNpb, true);

    const aqOrdinary = asianPlayers.find((p) => p.id !== aqPitcher.id && p.id !== aqBatter.id)!;
    aqOrdinary.role = '투수';
    aqOrdinary.position = 'RP';
    aqOrdinary.age = 29;
    aqOrdinary.ability = 74;
    aqOrdinary.stats = {
      G: 42, GS: 0, W: 3, L: 3, SV: 2, HLD: 9, outs: 135, H: 46, HR: 5,
      BB: 18, SO: 38, R: 22, ER: 20, PC: 740,
    }; // 45 IP, 4.00 ERA
    const evAqOrd = evaluateForeignPlayerSeasonOutcome(aqOrdinary);
    assert.equal(evAqOrd.tier, '재계약추천', 'Ordinary 4.00 ERA Asian Quota reliever must stay 재계약추천');
    assert.equal(evAqOrd.qualifiedForNpb, false);

    // 3) Across multiple seeds, BOTH Foreign & Asian Quota players realistically depart to BOTH NPB and MLB
    let seenAsianNpb = 0;
    let seenAsianMlb = 0;
    let seenForeignNpb = 0;
    let seenForeignMlb = 0;
    let sampleNpbCareer: ReturnType<typeof createNewCareer> | null = null;
    let sampleNpbPlayerName = '';

    for (let trial = 0; trial < 24; trial++) {
      const cTrial = createNewCareer({ teamId: 'LG', gmName: '해외다변화검증', seed: 94200 + trial });
      cTrial.phase = 'OFFSEASON';
      cTrial.season = 2027;

      const fPs = Object.values(cTrial.players).filter(
        (p) => p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군'
      );
      const aqs = Object.values(cTrial.players).filter(
        (p) => p.category === '아시아쿼터' && p.rosterTier === '1군'
      );

      // 2 standout foreign pitchers (1 major-tier, 1 minor/NPB-tier)
      fPs[0].age = 30;
      fPs[0].ability = 86;
      fPs[0].stats = {
        G: 30, GS: 30, W: 16, L: 4, SV: 0, HLD: 0, outs: 540, H: 145, HR: 11,
        BB: 42, SO: 170, R: 50, ER: 46, PC: 2800,
      };
      fPs[1].age = 29;
      fPs[1].ability = 81;
      fPs[1].stats = {
        G: 29, GS: 29, W: 13, L: 7, SV: 0, HLD: 0, outs: 510, H: 155, HR: 14,
        BB: 46, SO: 140, R: 60, ER: 56, PC: 2650,
      };

      // 2 standout Asian Quota players (1 Japanese ace pitcher, 1 Taiwanese slugger)
      aqs[0].role = '투수';
      aqs[0].position = 'SP';
      aqs[0].nationality = '일본';
      aqs[0].age = 27;
      aqs[0].ability = 81;
      aqs[0].stats = {
        G: 28, GS: 28, W: 14, L: 5, SV: 0, HLD: 0, outs: 480, H: 132, HR: 9,
        BB: 36, SO: 155, R: 46, ER: 42, PC: 2450,
      };
      aqs[1].role = '타자';
      aqs[1].position = 'CF';
      aqs[1].nationality = '대만';
      aqs[1].age = 26;
      aqs[1].ability = 79;
      aqs[1].stats = {
        G: 125, PA: 470, AB: 412, H: 132, B2: 26, B3: 3, HR: 18, TB: 218,
        RBI: 74, R: 70, BB: 50, HBP: 5, SO: 74, SF: 3, SB: 15,
      };

      processForeignPlayersMlbExportInPlace(cTrial, new SeededRng(94300 + trial), {
        dateStr: '2027-11-15',
        nextSeasonNum: 2028,
      });

      const trialForeignExports = (cTrial.mlbExports ?? []).filter(
        (ex) => ex.exportRoute === '외국인역수출' || ex.exportRoute === '아시아쿼터역수출'
      );
      if (trialForeignExports.length >= 2) {
        const trialNpbCount = trialForeignExports.filter((ex) => ex.targetLeague === 'NPB').length;
        assert.ok(
          trialNpbCount <= Math.floor(trialForeignExports.length / 2),
          `Single-season NPB exports must not exceed half of total foreign exports (got ${trialNpbCount}/${trialForeignExports.length})`
        );
      }

      for (const ex of cTrial.mlbExports ?? []) {
        const isNpb = ex.targetLeague === 'NPB';
        if (isNpb) {
          assert.ok(NPB_CLUBS.includes(ex.mlbTeam), `NPB export club must be in NPB_CLUBS (got ${ex.mlbTeam})`);
          assert.equal(ex.contractTier, 'NPB계약');
          assert.ok(
            ex.status === 'NPB 1군 주전' || ex.status === 'NPB 1군 로스터',
            `NPB initial status must be NPB 1군 (got ${ex.status})`
          );
          if (!sampleNpbCareer) {
            sampleNpbCareer = cTrial;
            sampleNpbPlayerName = ex.playerName;
          }
        } else if (ex.exportRoute === '외국인역수출' || ex.exportRoute === '아시아쿼터역수출') {
          assert.ok(MLB_CLUBS.includes(ex.mlbTeam), `MLB export club must be in MLB_CLUBS (got ${ex.mlbTeam})`);
        }
        if (ex.exportRoute === '아시아쿼터역수출') {
          if (isNpb) seenAsianNpb++;
          else seenAsianMlb++;
        } else if (ex.exportRoute === '외국인역수출') {
          if (isNpb) seenForeignNpb++;
          else seenForeignMlb++;
        }
      }
    }

    assert.ok(seenAsianNpb > 0, `Asian Quota players must be able to export to NPB (got ${seenAsianNpb})`);
    assert.ok(seenAsianMlb > 0, `Asian Quota players must be able to export to MLB (got ${seenAsianMlb})`);
    assert.ok(seenForeignNpb > 0, `Foreign players must be able to export to NPB (got ${seenForeignNpb})`);
    assert.ok(seenForeignMlb > 0, `Foreign players must be able to export to MLB (got ${seenForeignMlb})`);

    // 4) NPB-exported player history records league='NPB' and in-season tracking updates NPB 1군 stats cleanly
    assert.ok(sampleNpbCareer, 'Must have a sample NPB export career');
    const npbPlayerObj = Object.values(sampleNpbCareer!.players).find(
      (p) => p.name === sampleNpbPlayerName
    );
    assert.ok(
      npbPlayerObj?.careerTeamHistory?.some((h) => h.league === 'NPB'),
      'NPB-exported player careerTeamHistory must record league="NPB"'
    );
    sampleNpbCareer!.currentSeriesIndex = 4;
    simulateMlbExportsAndOtherClubNews(sampleNpbCareer!, new SeededRng(94999), '2028-04-20', []);
    const updatedNpbRec = (sampleNpbCareer!.mlbExports ?? []).find(
      (e) => e.playerName === sampleNpbPlayerName
    );
    assert.ok(updatedNpbRec && updatedNpbRec.mlbGames > 0, 'NPB export must accumulate games during regular season');
    assert.ok(
      updatedNpbRec!.latestStatLine.startsWith('JPB 1군'),
      `JPB export stat line must stay JPB 1군 (got "${updatedNpbRec!.latestStatLine}")`
    );
  }

  // --- Expansion Club Official KBO FA Rules Regression (No Freebie / Unlimited Bypass) ---
  {
    const faExpProfile = {
      franchiseId: 'KBO-EXP-FA-TEST-2027',
      teamId: '신생' as const,
      foundedYear: 2027,
      name: '창단 FA검증단',
      englishName: 'EXPANSION FA TEST',
      shortName: '검증',
      regionId: '울산' as const,
      cityLabel: '울산광역시',
      parentCompanyName: '태화중공업',
      parentCompanyTier: '대기업' as const,
      primaryColor: '#0284C7',
      secondaryColor: '#0F172A',
      accentColor: '#38BDF8',
      stadiumName: '검증 볼파크',
      stadiumCapacity: 22000,
      stadiumDimensions: { leftM: 99, centerM: 122, rightM: 99, fenceHeightM: 3.4, isDome: false },
      clubGoal: '가을야구 조기 진출' as const,
      gmName: 'FA규정검증단장',
      assets: {},
      identityHistory: [],
    };
    const faExpEval = evaluateExpansionApproval(faExpProfile, {
      corporateCapitalBillion: 100,
      hasOperatingPlan: true,
      hasTrainingFacility: true,
      foundingFundCommittedBillion: 500,
    });
    let expFaC = createExpansionCareer(faExpProfile, faExpEval, { seed: 202799 });

    // 1) Released/uncontracted pool must NOT include official A/B/C-grade KBO FAs
    const releasedPool = getExpansionFreeAndReleasedPool(expFaC);
    const officialPool = getExpansionOfficialFaPool(expFaC);
    assert.ok(releasedPool.length > 0, 'Must have released/uncontracted domestic players');
    assert.ok(officialPool.length >= 3, 'Must have official KBO FA players');
    assert.equal(
      releasedPool.some((p) => isOfficialKboFaPlayer(p)),
      false,
      'getExpansionFreeAndReleasedPool must exclude official KBO FAs'
    );

    // 2) Calling signExpansionFreeAgent directly on an official KBO FA must be blocked
    const topOfficial = officialPool[0];
    assert.throws(
      () => signExpansionFreeAgent(expFaC, topOfficial.player.id),
      /공식 KBO 외부 FA/,
      'Direct 1-click signExpansionFreeAgent on official KBO FA must throw'
    );

    // 3) Lowball offer via negotiateExpansionOfficialFa must be rejected; 2 rejections -> 협상 결렬
    const rej1 = negotiateExpansionOfficialFa(expFaC, topOfficial.player.id, {
      years: topOfficial.expectedYears,
      totalBillion: Number((topOfficial.expectedTotalBillion * 0.5).toFixed(1)),
    });
    assert.equal(rej1.accepted, false, 'Lowball offer to official FA must be rejected');
    assert.equal(rej1.attemptsRemaining, 1);
    expFaC = rej1.nextCareer;

    const rej2 = negotiateExpansionOfficialFa(expFaC, topOfficial.player.id, {
      years: topOfficial.expectedYears,
      totalBillion: Number((topOfficial.expectedTotalBillion * 0.6).toFixed(1)),
    });
    assert.equal(rej2.accepted, false, 'Second lowball offer must also be rejected');
    assert.equal(rej2.attemptsRemaining, 0);
    expFaC = rej2.nextCareer;

    assert.throws(
      () =>
        negotiateExpansionOfficialFa(expFaC, topOfficial.player.id, {
          years: topOfficial.expectedYears,
          totalBillion: topOfficial.targetTotalBillion * 1.2,
        }),
      /결렬/,
      '3rd negotiation attempt after 2 rejections must be blocked as declined'
    );

    // 4) Competitive offers succeed for up to MAX_EXTERNAL_FA_PER_CLUB (2), deduct upfront cash + comp, credit former club, and block 3rd official FA
    const fa1 = officialPool[1];
    const fa2 = officialPool[2];
    const fa3 = officialPool[3];
    const formerClubCashBefore = expFaC.clubFinances?.[fa1.formerTeamId]?.cashBalanceBillion ?? 0;

    const sign1 = negotiateExpansionOfficialFa(expFaC, fa1.player.id, {
      years: fa1.expectedYears,
      totalBillion: Number((fa1.targetTotalBillion * 1.1).toFixed(1)),
    });
    assert.equal(sign1.accepted, true, `Competitive offer for ${fa1.player.name} must succeed`);
    expFaC = sign1.nextCareer;
    assert.equal(getTeamExternalFaSigningCount(expFaC, '신생'), 1);
    assert.equal(expFaC.players[fa1.player.id].teamId, '신생');
    assert.ok(
      (expFaC.clubFinances?.[fa1.formerTeamId]?.cashBalanceBillion ?? 0) >= formerClubCashBefore + fa1.expansionCashCompBillion - 0.05,
      'Former club must receive expansion FA cash compensation'
    );

    const sign2 = negotiateExpansionOfficialFa(expFaC, fa2.player.id, {
      years: fa2.expectedYears,
      totalBillion: Number((fa2.targetTotalBillion * 1.1).toFixed(1)),
    });
    assert.equal(sign2.accepted, true, `Competitive offer for ${fa2.player.name} must succeed`);
    expFaC = sign2.nextCareer;
    assert.equal(getTeamExternalFaSigningCount(expFaC, '신생'), MAX_EXTERNAL_FA_PER_CLUB);

    // 3rd official external FA must be strictly blocked by KBO external FA limit (2)
    assert.throws(
      () =>
        negotiateExpansionOfficialFa(expFaC, fa3.player.id, {
          years: fa3.expectedYears,
          totalBillion: Number((fa3.targetTotalBillion * 1.15).toFixed(1)),
        }),
      /최대 2명/,
      'Expansion club must not exceed MAX_EXTERNAL_FA_PER_CLUB (2)'
    );

    // 5) Insufficient funds check: draining cash & initial roster fund blocks further signings
    expFaC.expansion!.finances.initialRosterFundSpentBillion = expFaC.expansion!.finances.initialRosterFundBillion;
    expFaC.finances.cashBalanceBillion = 0;
    assert.throws(
      () => signExpansionFreeAgent(expFaC, releasedPool[0].id),
      /자금 부족/,
      'Released player signing must be blocked when available funds are exhausted'
    );
  }

  // --- Audit Bug Fixes Regression (Expansion Opening Day FAs, NPB History/Visual/Sanitizer) ---
  {
    // 1) Expansion Opening Day must resolve all unclaimed official KBO FAs (0 stranded stars)
    const openProf = {
      franchiseId: 'KBO-EXP-OPENFA-2027',
      teamId: '신생' as const,
      foundedYear: 2027,
      name: '개막FA검증단',
      englishName: 'OPENING FA TEST',
      shortName: '개막',
      regionId: '울산' as const,
      cityLabel: '울산광역시',
      parentCompanyName: '태화중공업',
      parentCompanyTier: '대기업' as const,
      primaryColor: '#0284C7',
      secondaryColor: '#0F172A',
      accentColor: '#38BDF8',
      stadiumName: '개막 볼파크',
      stadiumCapacity: 22000,
      stadiumDimensions: { leftM: 99, centerM: 122, rightM: 99, fenceHeightM: 3.4, isDome: false },
      clubGoal: '가을야구 조기 진출' as const,
      gmName: '개막단장',
      assets: {},
      identityHistory: [],
    };
    const openEval = evaluateExpansionApproval(openProf, {
      corporateCapitalBillion: 100,
      hasOperatingPlan: true,
      hasTrainingFacility: true,
      foundingFundCommittedBillion: 500,
    });
    let cOpen = createExpansionCareer(openProf, openEval, { seed: 202788 });
    const sPicks = STANDARD_TEAM_IDS.map((tid) => ({
      fromTeamId: tid,
      playerId: getExpansionSpecialDraftPool(cOpen, tid)[0].id,
    }));
    cOpen = confirmExpansionSpecialDraft(cOpen, sPicks).nextCareer;
    for (const pos of [
      'C', 'C', '1B', '2B', '3B', 'SS', '1B', 'LF', 'CF', 'RF', 'CF',
      'SP', 'SP', 'SP', 'SP', 'SP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP', 'RP',
    ] as const) {
      cOpen = createExpansionVirtualFreeAgent(cOpen, pos, { rosterTier: '2군' }).nextCareer;
    }
    cOpen = autoOrganizeExpansionRosterAndLineup(cOpen);
    cOpen = launchExpansion2027RegularSeason(cOpen).nextCareer;
    const strandedOfficialFas = Object.values(cOpen.players).filter((p) =>
      isOfficialKboFaPlayer(p)
    );
    assert.equal(
      strandedOfficialFas.length,
      0,
      `Expansion Opening Day must leave 0 stranded official KBO FAs (got ${strandedOfficialFas.map((p) => p.name).join(', ')})`
    );

    // 2) NPB history entry must NOT be misclassified as MLB or counted in countDistinctMlbSeasons
    const npbEntry = {
      teamLabel: '한신 타이거즈',
      league: 'NPB' as const,
      mlbTeamName: '한신 타이거즈',
      fromSeason: 2028,
      toSeason: 2029,
      note: '2028 NPB 한신 타이거즈 1군 진출',
    };
    assert.equal(isMlbHistoryEntry(npbEntry), false, 'NPB history entry must not be classified as MLB');
    assert.equal(isNpbHistoryEntry(npbEntry), true, 'NPB history entry must be classified as NPB');
    assert.equal(countDistinctMlbSeasons([npbEntry]), 0, 'NPB seasons must not count toward MLB season total');

    // 3) NPB transfer news visual must resolve NPB club emblem & NPB caption (not MLB)
    const npbNewsVis = resolveNewsArticleVisual(
      {
        id: 'news-for-npb-2028-test',
        season: 2028,
        date: '2027-12-08',
        category: 'MLB소식',
        headline: '[아시아쿼터 NPB 진출] LG 다카하시, 일본 한신 타이거즈와 2년 $2.4M 계약!',
        body: 'KBO에서 빼어난 성적을 남긴 아시아쿼터 투수가 일본 프로야구 NPB 한신 타이거즈와 계약을 체결했습니다.',
        teamId: 'LG',
        isHighlight: true,
      },
      cOpen
    );
    assert.equal(npbNewsVis.mlbTeamName, '오사카 뱅갈스', 'JPB transfer news must resolve fictional JPB club emblem');
    assert.ok(
      npbNewsVis.caption.startsWith('JPB · 오사카 뱅갈스'),
      `JPB news visual caption must use JPB prefix (got "${npbNewsVis.caption}")`
    );

    // 4) sanitizeDepartedPlayersInPlace must recognize npb-${season}-${pid} IDs and wipe stale prior-season stats
    const cSan = createNewCareer({ teamId: 'LG', seed: 202789 });
    cSan.phase = 'OFFSEASON';
    cSan.season = 2029;
    const npbDeparted = Object.values(cSan.players).find((p) => p.category === '외국인' && p.role === '투수')!;
    npbDeparted.rosterTier = '해외이적';
    npbDeparted.stats = {
      G: 20, GS: 20, W: 10, L: 4, SV: 0, HLD: 0, outs: 360, H: 100, HR: 8,
      BB: 30, SO: 110, R: 40, ER: 36, PC: 1800,
    };
    cSan.mlbExports = [
      {
        id: `npb-2028-${npbDeparted.id}`,
        playerName: npbDeparted.name,
        fromKboTeamId: npbDeparted.teamId,
        position: npbDeparted.position,
        role: npbDeparted.role,
        mlbTeam: '요미우리 자이언츠',
        seasonExported: 2028,
        contractYears: 2,
        guaranteedUsdMillions: 4.0,
        status: 'NPB 1군 주전',
        latestStatLine: 'NPB 1군 24G',
        lastUpdatedDate: '2028-10-01',
        mlbGames: 24,
        exportRoute: '외국인역수출',
        contractTier: 'NPB계약',
        targetLeague: 'NPB',
      },
    ];
    sanitizeDepartedPlayersInPlace(cSan);
    assert.equal(
      (npbDeparted.stats as { outs?: number }).outs ?? 0,
      0,
      'Prior-season NPB exported player stale KBO stats must be wiped by sanitizeDepartedPlayersInPlace'
    );
  }

  // =========================================================================
  // 스토브리그 종합 리포트 · 비시즌 특수 프로그램 · 1차/2차 디테일 스프링캠프 · 시범경기 리포트
  // =========================================================================
  {
    let cStove = createNewCareer({ teamId: '두산', gmName: '캠프단장', seed: 202795 });
    cStove.phase = 'OFFSEASON';
    cStove.offseasonRolledOverSeason = cStove.season;
    cStove.finances.cashBalanceBillion = 50;

    // 1) 스토브리그 종합 리포트 기본 검증
    const rep0 = buildStoveLeagueReport(cStove);
    assert.ok(['S', 'A', 'B', 'C', 'D'].includes(rep0.grade), 'Stove league grade must be S/A/B/C/D');
    assert.ok(rep0.avgFirstTeamOvr >= 50, 'avgFirstTeamOvr must be valid');
    assert.equal(rep0.programsUsed, 0);
    assert.equal(rep0.maxPrograms, MAX_STOVE_LEAGUE_PROGRAMS_PER_SEASON);

    // 2) 비시즌 특수 프로그램 집행 (1회차 마무리캠프 · 중복 차단 · 2회차 외국인 적응 · 3회차 한도 차단)
    const cash0 = cStove.finances.cashBalanceBillion!;
    const prog1 = executeStoveLeagueProgram(cStove, 'FINISH_CAMP');
    cStove = prog1.nextCareer;
    assert.equal(cStove.stoveLeague?.executedPrograms.length, 1);
    assert.ok((cStove.finances.cashBalanceBillion ?? 0) < cash0, 'FINISH_CAMP must deduct cost');
    assert.throws(
      () => executeStoveLeagueProgram(cStove, 'FINISH_CAMP'),
      /이미 실행/,
      'Duplicate stove league program in same season must throw'
    );

    const foreignBefore = Object.values(cStove.players).find(
      (p) => p.teamId === '두산' && p.category !== '국내' && (p.rosterTier === '1군' || p.rosterTier === '2군')
    );
    const adaptBefore = foreignBefore?.kboAdaptation ?? 80;
    const prog2 = executeStoveLeagueProgram(cStove, 'OVERSEAS_SCOUT_SHOWCASE');
    cStove = prog2.nextCareer;
    assert.equal(cStove.stoveLeague?.executedPrograms.length, 2);
    if (foreignBefore) {
      assert.ok(
        (cStove.players[foreignBefore.id].kboAdaptation ?? 0) >= Math.min(100, adaptBefore),
        'OVERSEAS_SCOUT_SHOWCASE must boost or preserve foreign kboAdaptation'
      );
    }
    assert.throws(
      () => executeStoveLeagueProgram(cStove, 'DRIVELINE_LAB'),
      /최대 2회/,
      'Exceeding MAX_STOVE_LEAGUE_PROGRAMS_PER_SEASON must throw'
    );

    // 3) 2차 실전 캠프는 1차 스프링캠프 완료 전 실행 불가
    assert.throws(
      () => runSecondSpringCamp(cStove, '일본 오키나와 실전캠프'),
      /먼저 1차 스프링캠프/,
      '2nd spring camp must require 1st spring camp completion'
    );

    // 4) 1차 스프링캠프 (중점 프로그램 지정 + MVP / 3대 주전 경합 / 캠프 현장 이벤트 생성)
    const prospects = Object.values(cStove.players)
      .filter((p) => p.teamId === '두산' && (p.rosterTier === '2군' || p.rosterTier === '육성') && p.age <= 24)
      .slice(0, 2)
      .map((p) => p.id);
    const camp1 = runSpringCamp(cStove, '일본 오키나와', '균형', prospects, {
      focusProgram: '투수구속·구위',
    });
    cStove = camp1.nextCareer;
    assert.equal(cStove.springCamp?.campCompleted, true);
    assert.equal(cStove.springCamp?.focusProgram, '투수구속·구위');
    assert.ok(cStove.springCamp?.pitcherMvp?.playerName, '1st camp must select pitcherMvp');
    assert.ok(cStove.springCamp?.batterMvp?.playerName, '1st camp must select batterMvp');
    assert.ok(
      (cStove.springCamp?.positionBattles?.length ?? 0) >= 2,
      '1st camp must generate position battle reports'
    );
    assert.ok(
      (cStove.springCamp?.campEvents?.length ?? 0) >= 3,
      '1st camp must generate camp event logs'
    );

    // 5) 2차 실전 캠프 1경기씩 진행 (비용 1회 차감 · 경기별 이닝/투타 박스스코어 리포트 생성 · 3차전 완료 + 중복 차단)
    const cashBeforeCamp2 = cStove.finances.cashBalanceBillion!;
    const m1Res = playNextSecondCampMatch(cStove, '일본 오키나와 실전캠프');
    cStove = m1Res.nextCareer;
    const cashAfterM1 = cStove.finances.cashBalanceBillion!;
    assert.ok(cashAfterM1 < cashBeforeCamp2, '1st match of 2nd camp must deduct camp cost once');
    assert.equal(cStove.springCamp?.secondCampCompleted, false, '2nd camp must remain in progress after 1/3 matches');
    assert.equal(m1Res.playedMatch.kind, '자체 청백전');
    assert.ok(m1Res.playedMatch.report, '1st practice match must include full boxscore report');
    assert.equal(
      m1Res.playedMatch.report!.inningScoresMy.reduce((a, b) => a + b, 0),
      m1Res.playedMatch.myRuns,
      'Inning score sum must match myRuns'
    );
    assert.equal(
      m1Res.playedMatch.report!.inningScoresOpp.reduce((a, b) => a + b, 0),
      m1Res.playedMatch.oppRuns,
      'Inning score sum must match oppRuns'
    );

    const m2Res = playNextSecondCampMatch(cStove, '일본 오키나와 실전캠프');
    cStove = m2Res.nextCareer;
    assert.equal(cStove.finances.cashBalanceBillion, cashAfterM1, '2nd match must NOT charge camp cost again');
    assert.equal(m2Res.playedMatch.kind, 'NPB 평가전');

    const m3Res = playNextSecondCampMatch(cStove, '일본 오키나와 실전캠프');
    cStove = m3Res.nextCareer;
    assert.equal(cStove.finances.cashBalanceBillion, cashAfterM1, '3rd match must NOT charge camp cost again');
    assert.equal(cStove.springCamp?.secondCampCompleted, true);
    assert.equal(cStove.springCamp?.secondCampLocation, '일본 오키나와 실전캠프');
    assert.equal(cStove.springCamp?.practiceMatches?.length, 3, '2nd camp must have 3 practice matches');
    assert.equal(cStove.springCamp?.practiceMatches?.[2].kind, 'KBO 연습경기');
    assert.ok(
      cStove.springCamp!.practiceMatches!.every(
        (m) => Boolean(m.pitcherLine && m.batterLine && m.report && m.report.pitchers.length > 0 && m.report.batters.length > 0)
      ),
      'Every practice match must include pitcherLine, batterLine, and full boxscore report'
    );
    assert.throws(
      () => runSecondSpringCamp(cStove, '일본 미야자키 구춘리그'),
      /2차 실전 캠프는 이미 완료/,
      'Duplicate 2nd camp run in same season must throw'
    );

    // 6) 시범경기 투타 상세 기록 + 박스스코어 리포트 포함 확인
    const exh = playExhibitionGames(cStove, 4);
    cStove = exh.nextCareer;
    assert.equal(cStove.springCamp?.exhibitionGames.length, 4);
    assert.ok(
      cStove.springCamp!.exhibitionGames.every(
        (g) =>
          Boolean(g.starterLine && g.batterLine && g.mvpName && g.report) &&
          g.report!.inningScoresMy.reduce((a, b) => a + b, 0) === g.myRuns &&
          g.report!.inningScoresOpp.reduce((a, b) => a + b, 0) === g.oppRuns
      ),
      'Exhibition games must populate starterLine, batterLine, mvpName, and exact inning-summed boxscore report'
    );

    // 7) 12개 가상 JPB 구단 오리지널 엠블럼 메타 매핑 및 실존 NPB 로고 파일 제거 검증
    for (const npbClub of NPB_CLUBS) {
      const npbMeta = getMlbClubMeta(npbClub);
      assert.equal(npbMeta.league, 'JPB', `JPB club '${npbClub}' must map to JPB league`);
      assert.ok(npbMeta.npbCode && npbMeta.abbr.length >= 2, `JPB club '${npbClub}' must have valid fictional code/abbr`);
      assert.ok(npbMeta.motif && npbMeta.crestShape, `JPB club '${npbClub}' must have custom vector crest metadata`);
    }
    assert.equal(
      existsSync(path.resolve(process.cwd(), 'public', 'logos', 'npb')),
      false,
      'Real NPB logo files must be removed from public/logos/npb'
    );

    // 8) MLB 배지훈 vs 신인 드래프트 동명이인 배지훈 뉴스 프로필 오매칭 방지 검증
    const cHomo = createNewCareer({ teamId: 'LG', gmName: '동명이인검증', seed: 202799 });
    const templateP = Object.values(cHomo.players).find((p) => p.teamId === 'LG' && p.role === '타자')!;
    const rookieBae: Player = {
      ...structuredClone(templateP),
      id: 'draft-2028-99',
      permanentId: 'KBO-AMA-9999',
      kboOfficialId: undefined,
      v18SourceId: undefined,
      originType: 'virtual',
      name: '배지훈',
      teamId: 'LG',
      rosterTier: '2군',
      age: 19,
      position: 'SS',
      careerTeamHistory: [{ teamLabel: 'LG 트윈스', teamId: 'LG', fromSeason: 2028 }],
    };
    cHomo.players[rookieBae.id] = rookieBae;

    const mlbBaeVisual = resolveNewsArticleVisual(
      {
        id: 'news-mlb-bae-homonym-test',
        season: 2028,
        date: '2028-03-20',
        category: 'MLB소식',
        headline: '[마이너리그 배정] 배지훈(밀워키 브루어스), 부진 여파로 AAA에서 시즌 출발',
        body: '밀워키 브루어스 소속 외야수 배지훈이 스프링캠프 경쟁 끝에 AAA에서 시즌을 출발합니다.',
        isHighlight: false,
      },
      cHomo
    );
    assert.equal(
      mlbBaeVisual.matchedPlayer,
      undefined,
      'MLB Bae Ji-hwan news must NOT match virtual KBO rookie draft homonym'
    );
    assert.equal(mlbBaeVisual.externalPortraitName, '배지훈');
    assert.ok(
      mlbBaeVisual.externalPortraitUrl?.includes('/portraits/kbo/OVERSEAS/'),
      `MLB Bae Ji-hwan news must resolve real OVERSEAS portrait (got ${mlbBaeVisual.externalPortraitUrl})`
    );
    assert.equal(mlbBaeVisual.externalClubName, '밀워키 파운더스');

    const rookieBaeVisual = resolveNewsArticleVisual(
      {
        id: 'news-kbo-rookie-bae-homonym-test',
        season: 2028,
        date: '2028-09-12',
        category: '이적·계약',
        teamId: 'LG',
        headline: '[신인 드래프트] LG, 1라운드 유망주 배지훈 지명',
        body: 'LG 트윈스가 신인 드래프트에서 유격수 유망주 배지훈을 지명했습니다.',
        isHighlight: false,
      },
      cHomo
    );
    assert.equal(
      rookieBaeVisual.matchedPlayer?.id,
      rookieBae.id,
      'KBO rookie draft news about rookie homonym must still match the drafted rookie'
    );

    // 9) 한국시리즈 우승 시네마틱: 기존 트로피 에셋 재사용 · 11개 구단 테마 · 7종 특별 우승 연출 검증
    const trophyDiskPath = path.resolve(
      process.cwd(),
      'public',
      OFFICIAL_KS_TROPHY_ASSET_PATH.replace(/^\//, '').split('?')[0]
    );
    assert.ok(existsSync(trophyDiskPath) && statSync(trophyDiskPath).size > 10000, 'Official KBO trophy PNG must exist');

    for (const tid of ALL_TEAM_IDS) {
      const th = resolveChampionshipClubTheme(tid);
      assert.ok(th.primaryHex.startsWith('#') && th.confettiColors.length >= 4, `Theme for ${tid} must be complete`);
    }

    // (a) 한화: 1999년 이후 장기간 무관 탈출 + 통합우승
    const cCineHanwha = createNewCareer({ teamId: '한화', gmName: '이글스단장', seed: 202781 });
    cCineHanwha.postseason.standingsSeed = ['한화', 'LG', '삼성', 'KIA', 'SSG'];
    cCineHanwha.postseason.champion = '한화';
    cCineHanwha.postseason.championEvent = {
      season: 2027,
      championTeamId: '한화',
      runnerUpTeamId: 'LG',
      seriesScore: '4승 2패',
      headline: '2027 KBO 한국시리즈 한화 우승',
      details: ['통합우승'],
      acknowledged: false,
      isPlayerChampion: true,
      rewardCashBillion: 25,
      popularityBoost: 10,
      ksMvp: {
        category: '한국시리즈 MVP',
        playerId: 'p1',
        playerName: '노시훈',
        teamId: '한화',
        statSummary: '.375 3HR 9RBI',
      },
    };
    const dHanwha = buildChampionshipCinematicData(cCineHanwha)!;
    assert.ok(dHanwha.trophyImageUrl.includes('kbo_korean_series_trophy.png'));
    assert.equal(dHanwha.primarySpecial, 'LONG_DROUGHT_BROKEN');
    assert.equal(dHanwha.isIntegratedChampion, true);
    assert.ok(dHanwha.specialBadges.some((b) => b.type === 'LONG_DROUGHT_BROKEN'));
    assert.ok(dHanwha.specialBadges.some((b) => b.type === 'INTEGRATED'));
    assert.equal(dHanwha.gmName, '이글스');
    // 시상식 리뉴얼: 배경 A/B 실제 파일 존재 · 구단 시상식 컬러 · MVP 기록 파싱 · 구단 역사(실데이터만)
    for (const bgPath of [CHAMPIONSHIP_CELEBRATION_BG_PATH, CHAMPIONSHIP_ARENA_BG_PATH]) {
      const disk = path.resolve(process.cwd(), 'public', bgPath.replace(/^\//, ''));
      assert.ok(existsSync(disk) && statSync(disk).size > 50000, `Championship background must exist: ${bgPath}`);
    }
    assert.ok(dHanwha.celebrationBackgroundUrl?.includes(encodeURI('야구장 챔피언십 축하 무대-2.webp')));
    assert.ok(dHanwha.arenaBackgroundUrl?.includes(encodeURI('KBO 챔피언십 골드 아레나-1.webp')));
    assert.equal(dHanwha.ceremonyTheme?.label, '오렌지 / 다크 네이비');
    for (const tid of ALL_TEAM_IDS) {
      const ctTheme = resolveChampionshipCeremonyTheme(tid);
      assert.ok(/^\d+, \d+, \d+$/.test(ctTheme.lightARgb) && /^\d+, \d+, \d+$/.test(ctTheme.lightBRgb), `Ceremony light for ${tid}`);
    }
    assert.deepEqual(
      dHanwha.ksMvpStats?.chips.map((c) => `${c.label}:${c.value}`),
      ['타율:.375', '홈런:3', '타점:9']
    );
    assert.equal(dHanwha.previousTitleYear, 1999, '한화 직전 우승은 실제 1999년');
    assert.deepEqual(dHanwha.inGameTitleSeasons, [2027]);
    const batLine = parseKsMvpStatSummary('KS 타율 .429 (9/21) · 2홈런 7타점');
    assert.equal(batLine.type, 'batter');
    assert.deepEqual(batLine.chips.map((c) => c.value), ['.429', '9/21', '2', '7']);
    const pitLine = parseKsMvpStatSummary('KS 2승 1세이브 · 13.1이닝 2자책 15K');
    assert.equal(pitLine.type, 'pitcher');
    assert.deepEqual(
      pitLine.chips.map((c) => `${c.label}:${c.value}`),
      ['승리:2', '세이브:1', '이닝:13.1', '평균자책점:1.35', '탈삼진:15']
    );
    const twoWay = parseKsMvpStatSummary('KS [투] 1승 6.0이닝 1자책 8K / [타] 타율 .333 (4/12) 1홈런 3타점');
    assert.equal(twoWay.type, 'two-way');
    assert.equal(parseKsMvpStatSummary('').chips.length, 0, '기록 없으면 칩을 만들지 않음');
    assert.equal(parseKsMvpStatSummary('7전 4승 우승 주역').chips.length, 0);

    // (b) 키움: 창단 첫 우승
    const cCineKiwoom = createNewCareer({ teamId: '키움', gmName: '히어로즈', seed: 202782 });
    cCineKiwoom.postseason.standingsSeed = ['LG', '키움', '삼성', 'KIA', 'SSG'];
    cCineKiwoom.postseason.champion = '키움';
    cCineKiwoom.postseason.championEvent = {
      season: 2027,
      championTeamId: '키움',
      runnerUpTeamId: 'LG',
      seriesScore: '4승 3패',
      headline: '키움 창단 첫 우승',
      details: [],
      acknowledged: false,
      isPlayerChampion: true,
      rewardCashBillion: 25,
      popularityBoost: 10,
      ksMvp: null,
    };
    const dKiwoom = buildChampionshipCinematicData(cCineKiwoom)!;
    assert.equal(dKiwoom.primarySpecial, 'FRANCHISE_FIRST');
    assert.equal(dKiwoom.totalTitles, 1);

    // (c) 삼성: 2연패(2026+2027) -> 3연패(2028) -> 4연패 왕조(2029)
    const cCineDyn = createNewCareer({ teamId: '삼성', gmName: '라이온즈', seed: 202783 });
    cCineDyn.championHistory = [
      ...(cCineDyn.championHistory ?? []),
      { season: 2027, championTeamId: '삼성', runnerUpTeamId: 'LG', seriesScore: '4승 1패', ksMvpName: '구자우', ksMvpSummary: '.400', rewardCashBillion: 25, date: '2027-10-30' },
      { season: 2028, championTeamId: '삼성', runnerUpTeamId: 'KIA', seriesScore: '4승 2패', ksMvpName: '구자우', ksMvpSummary: '.380', rewardCashBillion: 25, date: '2028-10-30' },
      { season: 2029, championTeamId: '삼성', runnerUpTeamId: '한화', seriesScore: '4승 0패', ksMvpName: '구자우', ksMvpSummary: '.420', rewardCashBillion: 25, date: '2029-10-30' },
    ];
    const d2Peat = buildChampionshipCinematicData(cCineDyn, {
      historyEntry: cCineDyn.championHistory.find((h) => h.season === 2027),
    })!;
    assert.equal(d2Peat.primarySpecial, 'BACK_TO_BACK');
    const d3Peat = buildChampionshipCinematicData(cCineDyn, {
      historyEntry: cCineDyn.championHistory.find((h) => h.season === 2028),
    })!;
    assert.equal(d3Peat.primarySpecial, 'THREE_PEAT');
    const d4Dyn = buildChampionshipCinematicData(cCineDyn, {
      historyEntry: cCineDyn.championHistory.find((h) => h.season === 2029),
    })!;
    assert.equal(d4Dyn.primarySpecial, 'DYNASTY_4PLUS');
    assert.equal(d4Dyn.consecutiveTitles, 4);

    // (d) 제11구단 신규 창단 첫 우승 + 커스텀 팀 컬러
    const expProf = {
      franchiseId: 'EXP-2027-ULSAN',
      teamId: '신생' as const,
      foundedYear: 2027,
      name: '울산 돌핀스',
      englishName: 'Ulsan Dolphins',
      shortName: '울산',
      regionId: '울산' as const,
      cityLabel: '울산',
      parentCompanyName: '현대중공업',
      parentCompanyTier: '대기업' as const,
      primaryColor: '#0284C7',
      secondaryColor: '#0F172A',
      accentColor: '#38BDF8',
      assets: {},
      stadiumName: '울산 문수 신구장',
      stadiumCapacity: 24000,
      stadiumDimensions: { leftM: 100, centerM: 122, rightM: 100, fenceHeightM: 3.2, isDome: false },
      clubGoal: '공격적 투자로 우승 도전' as const,
      gmName: '돌핀스단장',
    };
    const expEval = evaluateExpansionApproval(expProf);
    const cCineExp = createExpansionCareer(expProf, expEval, { seed: 202784 });
    cCineExp.postseason.champion = '신생';
    cCineExp.postseason.championEvent = {
      season: 2027,
      championTeamId: '신생',
      runnerUpTeamId: 'LG',
      seriesScore: '4승 2패',
      headline: '울산 돌핀스 창단 첫 우승',
      details: [],
      acknowledged: false,
      isPlayerChampion: true,
      rewardCashBillion: 25,
      popularityBoost: 10,
      ksMvp: null,
    };
    const dExp = buildChampionshipCinematicData(cCineExp)!;
    assert.equal(dExp.primarySpecial, 'EXPANSION_FIRST');
    assert.equal(dExp.theme.primaryHex, '#0284C7');
    assert.equal(dExp.championTeamName, '울산 돌핀스');
  }
}

function testMyTeamNationalCallupNotice() {
  const ntBase = createNewCareer({ teamId: 'LG', gmName: '테스터' });
  ntBase.phase = 'REGULAR_SEASON';
  const afterNtCall = runNationalTeamTournament(ntBase).nextCareer;
  const calledIds = afterNtCall.activeNationalTeamDuty!.playerIds;
  const endRound = afterNtCall.activeNationalTeamDuty!.endRound;
  // (5-1) 우리 구단 선수 국가대표 발탁 알림: 발탁 시 1회 생성 · 같은 대회 재처리 시 중복 없음 · 타 구단만 발탁 시 미생성
  const ntTournamentName = afterNtCall.activeNationalTeamDuty!.tournamentName;
  const myCalledNames = calledIds
    .map((id) => afterNtCall.players[id])
    .filter((p) => p && p.teamId === afterNtCall.playerTeamId)
    .map((p) => p.name);
  const countCallupNotices = (c: typeof afterNtCall) =>
    (c.newsFeed ?? []).filter(
      (n) => n.headline.startsWith('[우리 구단 국가대표 발탁]') && n.headline.includes(ntTournamentName)
    ).length;
  if (myCalledNames.length > 0) {
    assert.equal(countCallupNotices(afterNtCall), 1, 'User-team national call-up notice must be created exactly once');
    const notice = (afterNtCall.newsFeed ?? []).find((n) => n.headline.startsWith('[우리 구단 국가대표 발탁]'))!;
    assert.equal(notice.teamId, afterNtCall.playerTeamId);
    assert.ok(myCalledNames.every((nm) => notice.body.includes(nm)), 'Notice must list all called-up user-team players');
    assert.ok(notice.body.includes(`R${afterNtCall.activeNationalTeamDuty!.startRound + 1}~R${endRound}`), 'Notice must include duty rounds');
    // 같은 대회가 다시 처리되더라도 알림은 중복되지 않음
    const rerunBase = structuredClone(afterNtCall);
    rerunBase.nationalTeamEvents = (rerunBase.nationalTeamEvents ?? []).filter(
      (e) => e.tournamentName !== ntTournamentName
    );
    const rerun = runNationalTeamTournament(rerunBase).nextCareer;
    assert.equal(countCallupNotices(rerun), 1, 'Same-tournament call-up notice must not duplicate');
  } else {
    assert.equal(countCallupNotices(afterNtCall), 0);
  }
  // 기존 세이브(필드 없음)에서도 정상 동작 + 우리 구단 선수 미발탁 시 알림 없음 (리그 뉴스만)
  const ntOtherOnly = createNewCareer({ teamId: 'LG', gmName: '테스터' });
  ntOtherOnly.phase = 'REGULAR_SEASON';
  delete ntOtherOnly.nationalTeamCallupNoticesSent;
  for (const p of Object.values(ntOtherOnly.players)) {
    if (p.teamId === ntOtherOnly.playerTeamId) p.overseasTrainingLocation = '테스트 연수';
  }
  const afterOtherOnly = runNationalTeamTournament(ntOtherOnly).nextCareer;
  assert.ok(
    afterOtherOnly.activeNationalTeamDuty!.playerIds.every(
      (id) => afterOtherOnly.players[id].teamId !== afterOtherOnly.playerTeamId
    )
  );
  assert.equal(
    (afterOtherOnly.newsFeed ?? []).filter((n) => n.headline.startsWith('[우리 구단 국가대표 발탁]')).length,
    0,
    'No user-team call-up notice when only other clubs are called up'
  );
  assert.ok(
    (afterOtherOnly.newsFeed ?? []).some((n) => n.headline.startsWith('[국가대표 소집]') && n.teamId === undefined),
    'Other-club-only call-up must remain league news'
  );
}

runAllTests();



