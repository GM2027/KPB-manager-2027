import { pickInjuryKind } from '../data/injuryCatalog';
import { advanceTeamDevelopmentInPlace } from './playerDevelopmentEngine';
import { legacyFnv } from '../data/legacyNameSeeds';
import {
  archiveCompletedInjuryInPlace,
  hydrateInjuryRehabStateInPlace,
  tickPostInjurySharpnessInPlace,
} from './injuryRehabEngine';
import { verifyPlayerIncentiveConditionAchieved } from './longTermContractEngine';
import { queueMediaInterviewInPlace } from './mediaInterviewEngine';
import { isBattingFocus, isStuffFocus, isTrainingFocusMatched } from './trainingFocus';
import { cloneCareerState } from './cloneCareerState';
import { getYoungRookieTargetOvr, isYoungAwardRookie } from './rookieShowcase';
import { announceExpiringCoachesInPlace } from './coachMarketEngine';
import { processInSeasonAiClubTradesInPlace } from './aiClubTradeEngine';
import { syncManagerTenuresInPlace } from './managerTenureEngine';
import { syncVirtualForeignTeamPortraitsInPlace } from '../data/virtualForeignTeamPortraits';
import { syncAllAgesToDateInPlace } from './ageEngine';
import { adjustAiClubFinancesInPlace, updateClubFinancesForSeriesInPlace } from './clubFinancesEngine';
import { autoSettleUnpaidObligationsInPlace } from './salaryCapEngine';
import { isMilitaryServing } from './militaryEngine';
import { DEFAULT_INVESTMENTS, TICKET_PRICE_CONFIG } from '../data/financesData';
import { getV18EngineSkillBonus } from '../data/kboRealMetrics';
import {
  computeTravelDistanceKm,
  getActiveTeamIds,
  KBO_TEAMS,
  TEAM_IDS,
  upsertChampionRecord,
} from '../data/kboTeams';
import {
  getKboFirstTeamLimits,
  getTeamForeignQuotaLimits,
  normalizeGameDayActiveInPlace,
  recordExpansionMilestoneInPlace,
  restoreHealedPlayerGameDayActiveInPlace,
} from './expansionRules';
import { archiveCareerSeasonStatsToHistoricalInPlace } from '../data/playerMetadata';
import { joinPendingDraftedRookiesInPlace } from './rookieJoinEngine';
import { enforceOvrPotInvariantInPlace } from '../data/v18Importer';
import {
  ensurePlayerOotpRatingsInPlace,
  evolvePlayerOotpSubRatingsInPlace,
} from './ootpRatingsEngine';
import {
  advanceFaCompetitionRoundInPlace,
} from './faCompetitionEngine';
import {
  RealisticGameSimInput,
  RealisticGameSimResult,
  simulateRealisticBaseballGame,
} from './gamePlayEngine';
import {
  optimizeBattingLineup,
  optimizeOrderForFixedNineStarters,
} from './lineupOptimizer';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import {
  applyPositionTrainingProgressInPlace,
  getPositionProficiency,
  recordPositionAppearanceAndGrowProficiencyInPlace,
} from './positionEngine';
import { addDaysIso } from './schedule';
import { maybeRunKboAllStarEventInPlace } from './allStarEngine';
import { ensureAiPostseason30InPlace } from './postseasonRosterEngine';
import { getEffectiveTeamStadium } from './stadiumCustomEngine';
import {
  advanceStadiumSystemOnDateInPlace,
  computeDynamicGameAttendance,
  ensureStadiumSystemInPlace,
  getStadiumFacilityEffects,
  getTeamStadium,
  getTeamStadiumParkFactors,
  recordStadiumChampionshipWonInPlace,
  settleStadiumGameAttendanceAndFinanceInPlace,
} from './stadiumManagementEngine';
import {
  BatterStats,
  BoxscoreBatterLine,
  BoxscorePitcherLine,
  CareerSave,
  Coach,
  ChampionRecord,
  GameRecord,
  GrowthLog,
  InjuryLog,
  InjurySeverity,
  KeyPerformer,
  LockedGameLineupPlan,
  LockedGameLineupSlot,
  PitcherStats,
  Player,
  PlayerGrowthCurveProfile,
  PlayerSeasonArc,
  SeriesFinancialSummary,
  TeamId,
} from '../types/kbo';
import {
  archiveCompletedSeasonRecords,
  checkAndAutoRunNationalTeamEvents,
  checkCareerMilestonesAndRecords,
  computeReverseDraftOrder,
  ensureFranchiseState,
  evaluateSeasonOwnerGrade,
  generateEndOfSeasonPostingRequests,
  generatePostSeriesCoachFeedbackAndReports,
  generateVerifiedSeriesRecapNews,
  getActiveKboRuleModifiers,
  getTeamRetiredNumbers,
  isPlayerOnNationalTeamDuty,
  processLeagueManagerFiringsAndOtherClubGms,
  processOffseasonOtherClubMlbPostings,
  processOverseasTrainingReturns,
  processSeriesEventsAndComplaints,
  releaseReturnedNationalTeamPlayers,
  simulateFuturesSeriesAndRehab,
  simulateMlbExportsAndOtherClubNews,
  unlockTrophy,
} from './franchiseSystems';
import {
  applyOffDayPitcherRecoveryInPlace,
  buildRealisticPitchingPlan,
  evaluatePitcherCompetitionAndRolesInPlace,
  getLastStartInfo,
  isPitcherEligibleForGame,
  PitcherGamePlan,
  simulateInningByInningPitchingBox,
  updatePitcherWorkloadAfterGameInPlace,
} from './pitchingUsageEngine';
import {
  buildRealisticGameLineupAndBench,
  evaluateBatterCompetitionAndMoraleInPlace,
  GameBatterPlan,
  GameStarterSlot,
  getManualTwoWayBench,
  simulateInningByInningBattingBox,
  updateBatterWorkloadAndMoraleAfterGameInPlace,
} from './batterUsageEngine';
import { processWaiverLifecycleInPlace } from './waiverEngine';
import {
  applyKoreanSeriesChampionshipRewardsInPlace,
  getClubTitleCount,
  syncActingCaptainInPlace,
} from './leagueLifeEngine';
import {
  computePlayerRivalrySpiritBonus,
  escalateRivalryOnSeriesSweep,
  getRivalryEffectProfile,
  recordGameRivalryOutcome,
} from './rivalryEngine';
import { canPlayerAppearInFirstTeam } from './developmentalEngine';
import { computeLeagueParityShift } from './leagueParityEngine';
import {
  autoRecallHealedInjuryDemotedPlayersInPlace,
  INJURY_ACTIVATION_WAIT_DAYS,
  markInjuryDemotedPlayerForRecallInPlace,
  trackInjuryMissedGameInPlace,
} from './injuryRecallEngine';
import { computeClubFranchiseMerchandise } from './franchiseStarEngine';
import { processMonthlyAmateurAndOverseasInPlace } from './amateurOverseasEngine';
import { evaluateLeagueWeeklyDissatisfactionInPlace } from './dissatisfactionEngine';
import {
  runOfficialSeasonAwardsCeremonyInPlace,
  syncSeasonRookieEligibilityInPlace,
} from './kboAwardsEngine';
import {
  computePitcherBatterMatchupEdge,
  degradeFacilitiesPerSeries,
  DIFFICULTY_CONFIG,
  ensureDeepFranchiseState,
  generateGameWeather,
  getFacilityEffectivenessMult,
  maybeTriggerDeepFrontOfficeEvent,
  notifyTradeMarketReopenedAfterKoreanSeriesInPlace,
  processTradeWindowLifecycleInPlace,
  updateMedicalRehabProgress,
  updateOveruseAfterGame,
} from './deepFranchise';
import { refreshIncomingTradeOffers } from './incomingTradeEngine';
import { evaluateUnexpectedStarCheckpointsInPlace } from './unexpectedStarEngine';
import { SeededRng } from './rng';
import {
  advanceFirstTeamAdaptationInPlace,
  getExperienceGrowthChance,
  getFirstTeamExperienceBonus,
  getFirstTeamProspectDevBonus,
  getFuturesLevelFitBonus,
  getGrowthTypeAgeBias,
  getPitcherGrowthPerfScore,
  isRookieGrowthProtected,
  ROOKIE_MAX_SEASON_DECLINE,
  STAGNANT_SEASONS_FOR_POT_DECLINE,
  tracksFirstTeamAdaptation,
} from './youngPlayerGrowth';
import { accumulateTeamSeasonStatsInPlace } from './teamSeasonStatsEngine';
import { applyClubInvestmentPeriodicEffectsInPlace, createClubInvestmentRng } from './clubInvestmentEngine';
import {
  finalizeCompletedSeasonRegistrationInPlace,
  releaseExpiredFaPlayersToMarket,
} from './transactions';
import {
  calcERA,
  calcOPS,
  calcWHIP,
  computeStandings,
  emptyBatterStats,
  emptyPitcherStats,
  formatIP,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
  isTwoWayAutoDual,
} from './stats';

function cloneCareer(career: CareerSave): CareerSave {
  return cloneCareerState(career);
}

function bumpVersion(version: string): string {
  const m = version.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return `${version}.1`;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  const patch = Number(m[3]) + 1;
  return `v${major}.${minor}.${patch}`;
}

function hashSeasonDiversity(text: string): number {
  const h = legacyFnv(text);
  return h >>> 0;
}

/**
 * 시즌별 선수 커리어 다양성 초기화 (결정론적·세이브 영속)
 * - 개인별 성장/노쇠 곡선(growthCurveProfile) 최초 1회 부여
 * - 시즌마다 깜짝 활약 / 슬럼프 / 후반기 반등 / 평온 흐름(seasonArc)을 제한된 범위([-2.2, +2.4])로 배정
 * - 이미 해당 시즌에 확정된 흐름은 재로드 시 절대 변하지 않음
 */
export function ensureSeasonPlayerArcsInPlace(career: CareerSave): void {
  const season = career.season;
  const seed = career.seed ?? 2026;
  const needsSeasonInit = career.seasonArcInitializedSeason !== season;

  for (const p of Object.values(career.players)) {
    if (!p.growthCurveProfile) {
      const gh = hashSeasonDiversity(`growth-${seed}-${p.id}`) % 100;
      const profile: PlayerGrowthCurveProfile =
        gh < 20 ? '조기개화' : gh < 65 ? '표준' : gh < 85 ? '대기만성' : '철강왕';
      p.growthCurveProfile = profile;
    }

    if (!needsSeasonInit && p.seasonArc && p.seasonArc.season === season) {
      continue;
    }

    const ah = hashSeasonDiversity(`arc-${seed}-${season}-${p.id}`);
    const roll = ah % 100;
    const mag = ((ah >>> 8) % 5) * 0.1; // 0.0 ~ 0.4
    let arc: PlayerSeasonArc;

    if (p.ability >= 80) {
      // 스타/주전 선수도 제한된 슬럼프·후반기 반등 가능 (능력치 지배력은 확고히 유지)
      if (roll < 10) {
        arc = {
          season,
          kind: '슬럼프',
          firstHalfDelta: Number((-1.05 - mag * 0.6).toFixed(2)),
          secondHalfDelta: Number((-0.65 - mag * 0.4).toFixed(2)),
        };
      } else if (roll < 22) {
        arc = {
          season,
          kind: '후반기반등',
          firstHalfDelta: Number((-0.9 - mag * 0.4).toFixed(2)),
          secondHalfDelta: Number((1.35 + mag * 0.6).toFixed(2)),
        };
      } else if (roll < 36) {
        arc = {
          season,
          kind: '깜짝활약',
          firstHalfDelta: Number((1.15 + mag * 0.7).toFixed(2)),
          secondHalfDelta: Number((1.0 + mag * 0.6).toFixed(2)),
        };
      } else {
        arc = {
          season,
          kind: '평온',
          firstHalfDelta: Number((((ah >>> 12) % 9) - 4) * 0.12),
          secondHalfDelta: Number((((ah >>> 16) % 9) - 4) * 0.12),
        };
      }
    } else if (p.ability >= 66) {
      // 평범한/준주전 선수의 깜짝 활약 또는 후반기 급성장 가능 (과도한 OVR 역전 방지)
      if (roll < 14) {
        arc = {
          season,
          kind: '깜짝활약',
          firstHalfDelta: Number((1.35 + mag * 0.7).toFixed(2)),
          secondHalfDelta: Number((1.2 + mag * 0.6).toFixed(2)),
        };
      } else if (roll < 26) {
        arc = {
          season,
          kind: '후반기반등',
          firstHalfDelta: Number((-0.35 - mag * 0.3).toFixed(2)),
          secondHalfDelta: Number((1.3 + mag * 0.7).toFixed(2)),
        };
      } else if (roll < 38) {
        arc = {
          season,
          kind: '슬럼프',
          firstHalfDelta: Number((-1.25 - mag * 0.7).toFixed(2)),
          secondHalfDelta: Number((-0.9 - mag * 0.5).toFixed(2)),
        };
      } else {
        arc = {
          season,
          kind: '평온',
          firstHalfDelta: Number((((ah >>> 12) % 9) - 4) * 0.12),
          secondHalfDelta: Number((((ah >>> 16) % 9) - 4) * 0.12),
        };
      }
    } else {
      if (roll < 12) {
        arc = {
          season,
          kind: '깜짝활약',
          firstHalfDelta: Number((1.2 + mag * 0.6).toFixed(2)),
          secondHalfDelta: Number((1.1 + mag * 0.5).toFixed(2)),
        };
      } else {
        arc = {
          season,
          kind: '평온',
          firstHalfDelta: Number((((ah >>> 12) % 7) - 3) * 0.12),
          secondHalfDelta: Number((((ah >>> 16) % 7) - 3) * 0.12),
        };
      }
    }

    p.seasonArc = arc;
  }

  // KBO 현실적 신인왕 레이스 보장: 매 시즌 개막 시점 신인왕 자격 보유 유망주 중 5~6명(타자/투수 균형, 구단당 최대 1명)이
  // 스프링캠프 개화('깜짝활약')로 1군 실전 경쟁력을 확보하여 풀타임(100G+/350PA+ 또는 90IP+/45G+) 신인왕 후보군을 형성
  if (needsSeasonInit) {
    const hasSeasonEligibility = Object.values(career.players).some(
      (p) => p.rookieEligibility?.season === season
    );
    if (!hasSeasonEligibility) {
      syncSeasonRookieEligibilityInPlace(career);
    }

    const validTeams = new Set<TeamId>(getActiveTeamIds(career));
    const eligibleRookies = Object.values(career.players).filter(
      (p) =>
        validTeams.has(p.teamId) &&
        p.category === '국내' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !p.injury &&
        !isMilitaryServing(p.militaryStatus) &&
        p.rookieEligibility?.season === season &&
        p.rookieEligibility.eligible &&
        p.potential >= 74 &&
        p.ability >= 52
    );

    const scoreRookieProspect = (p: Player): number => {
      const h = hashSeasonDiversity(`roy-breakout-${seed}-${season}-${p.id}`) % 100;
      const tierBonus = p.rosterTier === '1군' ? 8 : 0;
      const potScore = (p.potential - 70) * 1.15;
      const ovrScore = (p.ability - 50) * 0.9;
      return potScore + ovrScore + tierBonus + h * 0.14;
    };

    // 1~2년차 즉시전력 신인: 이미 다 자란 4~5년차에 밀리지 않도록 AI 구단 특급 유망주를 타자 2명·투수 1명까지 먼저 선정
    const usedBreakoutTeams = new Set<TeamId>();
    const youngRookies: Player[] = [];
    for (const role of ['타자', '투수', '타자'] as const) {
      const cand = Object.values(career.players)
        .filter(
          (p) =>
            p.role === role &&
            p.teamId !== career.playerTeamId &&
            validTeams.has(p.teamId) &&
            !usedBreakoutTeams.has(p.teamId) &&
            p.category === '국내' &&
            (p.rosterTier === '1군' || p.rosterTier === '2군') &&
            !p.injury &&
            !isMilitaryServing(p.militaryStatus) &&
            isYoungAwardRookie(p, season) &&
            p.potential >= 76 &&
            p.ability >= 54
        )
        .map((p) => {
          const h = hashSeasonDiversity(`roy-young-${seed}-${season}-${p.id}`) % 100;
          // 같은 포지션에 특급 주전이 버티는 구단은 기회가 적으므로 감점
          const blocked =
            role === '타자' &&
            (career.teams[p.teamId]?.lineupOrder ?? []).some((id) => {
              const x = career.players[id];
              return x && x.id !== p.id && x.position === p.position && x.ability >= 78;
            });
          return { p, score: p.ability + (p.potential - 70) * 0.5 + h * 0.08 - (blocked ? 8 : 0) };
        })
        .sort((a, b) => b.score - a.score)[0]?.p;
      if (!cand) continue;
      usedBreakoutTeams.add(cand.teamId);
      youngRookies.push(cand);
    }
    const youngRookieIds = new Set(youngRookies.map((p) => p.id));

    const pickRoleBreakouts = (role: '타자' | '투수', targetCount: number): Player[] => {
      const picked: Player[] = [];
      const sorted = eligibleRookies
        .filter((p) => p.role === role)
        .sort((a, b) => scoreRookieProspect(b) - scoreRookieProspect(a));
      for (const p of sorted) {
        if (picked.length >= targetCount) break;
        if (usedBreakoutTeams.has(p.teamId)) continue;
        usedBreakoutTeams.add(p.teamId);
        picked.push(p);
      }
      return picked;
    };

    const breakoutRookies = [
      ...youngRookies,
      ...pickRoleBreakouts('타자', 1),
      ...pickRoleBreakouts('투수', 1),
    ];

    for (const p of breakoutRookies) {
      const bh = hashSeasonDiversity(`roy-arc-${seed}-${season}-${p.id}`);
      const delta = Number((1.8 + ((bh % 5) * 0.12)).toFixed(2));
      p.seasonArc = {
        season,
        kind: '깜짝활약',
        firstHalfDelta: delta,
        secondHalfDelta: Number((delta - 0.15).toFixed(2)),
      };

      // 사용자 구단의 로스터·능력치는 단장 통제권을 존중해 직접 변경하지 않음 (시즌 개화 아크만 적용)
      if (p.teamId === career.playerTeamId) continue;

      const t = career.teams[p.teamId];
      if (!t) continue;

      // AI 구단 신인왕 후보: 현실적인 소폭 성장(+4 이내, 최대 73)만 부여해 기존 주전을 무리하게 밀어내지 않음
      // 기존 성장 이력·세부 개성을 보존하기 위해 evolvePlayerOotpSubRatingsInPlace로 반영
      const targetOvr = youngRookieIds.has(p.id)
        ? getYoungRookieTargetOvr(p, bh)
        : Math.min(p.potential, p.ability + 4, 71 + (bh % 3));
      if (p.ability < targetOvr) {
        evolvePlayerOotpSubRatingsInPlace({
          player: p,
          season,
          date: `${season}-03-28`,
          ovrDelta: targetOvr - p.ability,
          potDelta: 0,
          reason: '시즌 초 신인 유망주 개화',
          rng: new SeededRng((bh ^ season) >>> 0),
        });
      }

      if (p.rosterTier !== '1군' && p.ability >= 67) {
        p.rosterTier = '1군';
        p.gameDayActive = true;
        // 1군 인원 균형 유지: 같은 역할의 최약체 비주전 1군 선수(OVR 69 이하)만 2군으로 조정
        const rookieIsStarter = p.role === '투수' && (p.position === 'SP' || p.pitchRole === '선발');
        const demoteCandidate = Object.values(career.players)
          .filter(
            (x) =>
              x.teamId === p.teamId &&
              x.id !== p.id &&
              x.role === p.role &&
              x.rosterTier === '1군' &&
              x.category === '국내' &&
              x.ability <= 69 &&
              !t.lineupOrder.includes(x.id) &&
              !x.rookieEligibility?.eligible &&
              !(p.role === '투수' && !rookieIsStarter && t.rotationOrder.includes(x.id))
          )
          .sort((a, b) => a.ability - b.ability)[0];
        if (demoteCandidate) {
          demoteCandidate.rosterTier = '2군';
          demoteCandidate.gameDayActive = false;
          t.lineupOrder = t.lineupOrder.filter((id) => id !== demoteCandidate.id);
          t.benchOrder = t.benchOrder.filter((id) => id !== demoteCandidate.id);
          t.rotationOrder = t.rotationOrder.filter((id) => id !== demoteCandidate.id);
          t.bullpenOrder = t.bullpenOrder.filter((id) => id !== demoteCandidate.id);
          if (t.lineupPositions) delete t.lineupPositions[demoteCandidate.id];
        }
      }

      if (p.rosterTier !== '1군') continue;

      if (p.role === '타자') {
        const opt = optimizeBattingLineup(career, p.teamId);
        if (opt.lineupOrder.length === 9) {
          const starterSet = new Set(opt.lineupOrder);
          t.lineupOrder = [...opt.lineupOrder];
          t.lineupPositions = { ...opt.lineupPositions };
          t.benchOrder = Object.values(career.players)
            .filter(
              (x) =>
                x.teamId === p.teamId &&
                x.role === '타자' &&
                x.rosterTier === '1군' &&
                !starterSet.has(x.id)
            )
            .sort((a, b) => b.ability - a.ability)
            .map((x) => x.id);
        }
      } else {
        const wantsStarter = p.position === 'SP' || p.pitchRole === '선발';
        if (wantsStarter) {
          p.pitchRole = '선발';
          if (!t.rotationOrder.includes(p.id)) {
            t.bullpenOrder = t.bullpenOrder.filter((id) => id !== p.id);
            if (t.rotationOrder.length < 5) {
              t.rotationOrder.push(p.id);
            } else {
              // 5선발 중 최약체와 교체
              const weakestIdx = t.rotationOrder
                .map((id, idx) => ({ id, idx, ovr: career.players[id]?.ability ?? 99 }))
                .sort((a, b) => a.ovr - b.ovr)[0]?.idx;
              if (weakestIdx !== undefined) {
                const displacedId = t.rotationOrder[weakestIdx];
                t.rotationOrder[weakestIdx] = p.id;
                if (displacedId && !t.bullpenOrder.includes(displacedId)) {
                  t.bullpenOrder.push(displacedId);
                }
              }
            }
          }
        } else {
          p.pitchRole = p.ability >= 74 ? '셋업맨' : '필승조';
          if (!t.bullpenOrder.includes(p.id) && !t.rotationOrder.includes(p.id)) {
            t.bullpenOrder.unshift(p.id);
          }
        }
      }
    }
  }

  career.seasonArcInitializedSeason = season;

  // AI 구단 선수단도 역할·세부능력에 맞는 기본 집중훈련(trainingFocus)을 자동 배정해 사용자 구단과의 일방적 훈련 격차 해소
  ensureAiClubTrainingFocusInPlace(career);
}

/**
 * 구단별 실효 메디컬/아카데미 시설 투자 레벨 산출 (사용자: 실제 투자 레벨, AI: 구단 예산·구장 시설·연차 기반 현실적 레벨 2~4)
 */
function getEffectiveClubFacilityLevels(
  career: CareerSave,
  teamId: TeamId
): { medicalLevel: number; academyLevel: number; medCondMult: number; acadCondMult: number } {
  if (teamId === career.playerTeamId) {
    return {
      medicalLevel: Math.max(1, Math.min(5, career.finances.investments?.medicalLevel ?? 1)),
      academyLevel: Math.max(1, Math.min(5, career.finances.investments?.academyLevel ?? 1)),
      medCondMult: getFacilityEffectivenessMult(career.finances.facilityCondition?.medical),
      acadCondMult: getFacilityEffectivenessMult(career.finances.facilityCondition?.academy),
    };
  }
  const budgetCap =
    career.clubFinances?.[teamId]?.ownerBudgetCapBillion ??
    (KBO_TEAMS[teamId]?.ticketDemandMultiplier && KBO_TEAMS[teamId].ticketDemandMultiplier >= 1.1 ? 155 : 135);
  const seasonBoost = Math.min(1, Math.max(0, Math.floor((career.season - 2027) / 2)));
  const baseTier = budgetCap >= 155 ? 3 : budgetCap >= 135 ? 2.5 : 2;
  const stEff = career.stadiumSystem ? getStadiumFacilityEffects(career, teamId) : null;
  const medAdj = stEff && stEff.injuryRiskMult <= 0.99 ? 0.5 : 0;
  const acadAdj = stEff && stEff.trainingEfficiencyMult >= 1.01 ? 0.5 : 0;
  return {
    medicalLevel: Math.max(2, Math.min(4, Math.round(baseTier + medAdj + seasonBoost))),
    academyLevel: Math.max(2, Math.min(4, Math.round(baseTier + acadAdj + seasonBoost))),
    medCondMult: 0.95,
    acadCondMult: 0.95,
  };
}

/**
 * AI 구단 1군·2군 현역 선수에게 역할·능력치 특성에 맞는 기본 집중훈련 자동 배정 (사용자 구단과 훈련 시스템 형평성 보장)
 */
function ensureAiClubTrainingFocusInPlace(career: CareerSave): void {
  for (const p of Object.values(career.players)) {
    if (
      p.teamId === career.playerTeamId ||
      p.trainingFocus !== null ||
      (p.rosterTier !== '1군' && p.rosterTier !== '2군' && p.rosterTier !== '육성') ||
      isMilitaryServing(p.militaryStatus)
    ) {
      continue;
    }
    if (p.role === '투수') {
      const opt = p.ootpRatings?.pitching;
      const stuff = opt?.stuff.cur ?? p.ability;
      const ctrl = opt?.control.cur ?? p.ability;
      p.trainingFocus = ctrl + 3 < stuff ? '제구' : '구위';
    } else {
      const spd = p.ootpRatings?.baserunning.speed ?? p.v18Ratings?.batting?.speed ?? 55;
      const posIsDefenseCore = p.position === 'C' || p.position === 'SS' || p.position === 'CF';
      if (posIsDefenseCore && p.ability < 74) {
        p.trainingFocus = '수비';
      } else if (spd >= 76 && p.ability < 76) {
        p.trainingFocus = '주루';
      } else {
        p.trainingFocus = '타격';
      }
    }
  }
}

/**
 * 경기별 선수 활약 보정치 (능력치 지배력을 해치지 않도록 [-2.6, +2.8] 엄격 제한)
 * 반영 요소: 컨디션(form), 시즌 최근 성적 흐름, 시즌 아크(깜짝활약/슬럼프/후반기반등),
 * 좌우투수 상성, 홈·원정 성향, 상대 구단별 강세·약세
 */
export function computePlayerGameDayPerformanceDelta(
  career: CareerSave,
  player: Player,
  oppTeamId: TeamId,
  oppStarter: Player | undefined,
  isHome: boolean,
  round: number
): number {
  const seed = career.seed ?? 2026;
  // 1. 컨디션 영향 (일시적 슬럼프·상승세가 본래 능력치를 과도하게 역전시키지 않도록 완만 적용)
  const formDelta = player.form * 0.28;

  // 2. 최근/시즌 경기력 모멘텀 (표본 충분 시 제한 반영 · 악순환 피드백 방지 · 투타겸업 양면 지원)
  let recentPerfDelta = 0;
  let perfSamples = 0;
  if (player.role === '타자' || player.isTwoWay) {
    const bs = getPlayerSeasonBatterStats(player);
    if (bs && (bs.PA ?? 0) >= 45) {
      const ops = calcOPS(bs);
      if (ops !== null && Number.isFinite(ops)) {
        recentPerfDelta += Math.max(-0.55, Math.min(0.55, (ops - 0.755) * 3.0));
        perfSamples += 1;
      }
    }
  }
  if (player.role === '투수' || player.isTwoWay) {
    const ps = getPlayerSeasonPitcherStats(player);
    if (ps && (ps.outs ?? 0) >= 30) {
      const era = calcERA(ps.ER, ps.outs);
      if (era !== null && Number.isFinite(era)) {
        recentPerfDelta += Math.max(-0.55, Math.min(0.55, (4.35 - era) * 0.28));
        perfSamples += 1;
      }
    }
  }
  if (perfSamples > 1) {
    recentPerfDelta /= perfSamples;
  }

  // 3. 시즌 흐름 (전반기 <= 72G, 후반기 > 72G)
  const arc = player.seasonArc && player.seasonArc.season === career.season ? player.seasonArc : undefined;
  const arcDelta = arc ? (round <= 72 ? arc.firstHalfDelta : arc.secondHalfDelta) : 0;

  // 4. 좌우투수 상성 (타자 — OOTP 세부 좌/우 스플릿 보유 시 경기 엔진에서 직접 1회 반영하므로 중복 방지)
  let platoonDelta = 0;
  if (player.role === '타자' && oppStarter && !player.ootpRatings?.batting) {
    const bats = player.battingProfile?.bats ?? '우타';
    const throwsHand = oppStarter.pitchRepertoire?.throws ?? '우투';
    if (bats === '양타') {
      platoonDelta = 0.25;
    } else if ((bats === '좌타' && throwsHand === '우투') || (bats === '우타' && throwsHand === '좌투')) {
      platoonDelta = 0.62;
    } else {
      platoonDelta = -0.52;
    }
  }

  // 5. 홈·원정 성향 (선수별 결정론적 스플릿, ±0.55)
  const haHash = hashSeasonDiversity(`ha-${seed}-${player.id}`) % 11; // 0..10 -> -5..+5
  const homeBias = (haHash - 5) * 0.11;
  const homeAwayDelta = isHome ? homeBias : -homeBias * 0.85;

  // 6. 상대 구단별 상성 (선수×상대구단별 결정론적 스플릿, ±0.72)
  const oppHash = hashSeasonDiversity(`opp-${seed}-${career.season}-${player.id}-${oppTeamId}`) % 13; // 0..12 -> -6..+6
  const oppSplitDelta = (oppHash - 6) * 0.12;

  const raw = formDelta + recentPerfDelta + arcDelta + platoonDelta + homeAwayDelta + oppSplitDelta;
  if (!Number.isFinite(raw)) return 0;
  return Number(Math.max(-2.6, Math.min(2.8, raw)).toFixed(3));
}

/**
 * AI 감독 성적·컨디션 기반 라인업/선발 로테이션 주기적 조정
 * - 잘 치는 벤치 선수를 주전으로 승격하고 타순(중심·리드오프) 미세 조정
 * - 심각한 부진/컨디션 난조 선발은 5선발 또는 대기 선발과 교체
 */
export function adjustAiLineupsAndRotationByFormInPlace(
  career: CareerSave,
  roundOverride?: number
): void {
  const round = roundOverride ?? career.gamesPlayed;
  const halfPoint = Math.round((career.totalRegularGames || 144) / 2);
  for (const tid of getActiveTeamIds(career)) {
    if (tid === career.playerTeamId) continue;
    const t = career.teams[tid];
    const teamPlayers = Object.values(career.players).filter((p) => p.teamId === tid);

    const scoreBatter = (p: Player): number => {
      const arc = p.seasonArc && p.seasonArc.season === career.season
        ? (round <= halfPoint ? p.seasonArc.firstHalfDelta : p.seasonArc.secondHalfDelta)
        : 0;
      const bs = getPlayerSeasonBatterStats(p);
      const ops = bs && (bs.PA ?? 0) >= 45 ? calcOPS(bs) : null;
      const opsBonus = ops !== null && Number.isFinite(ops) ? Math.max(-3, Math.min(3.5, (ops - 0.74) * 14)) : 0;
      return p.ability + p.form * 1.0 + opsBonus * 0.65 + arc * 0.35 - Math.max(0, p.fatigue - 62) * 0.10;
    };

    // 1) AI 감독 멀티 포지션 기반 최적 라인업 주기 재구성 + 동급 이상 핫한 벤치 타자 <-> 부진한 비핵심 주전 교체
    if (round > 0 && round % 9 === 0) {
      const opt = optimizeBattingLineup(career, tid);
      if (opt.lineupOrder.length === 9) {
        const starterSet = new Set(opt.lineupOrder);
        t.lineupOrder = [...opt.lineupOrder];
        t.lineupPositions = { ...opt.lineupPositions };
        t.benchOrder = teamPlayers
          .filter(
            (p) =>
              p.role === '타자' &&
              p.rosterTier === '1군' &&
              !starterSet.has(p.id)
          )
          .sort((a, b) => b.ability - a.ability)
          .map((p) => p.id);
      }
    }

    const activeLineup = t.lineupOrder
      .map((id) => career.players[id])
      .filter((p): p is Player =>
        Boolean(
          p &&
            p.teamId === tid &&
            p.rosterTier === '1군' &&
            !p.injury &&
            canPlayerAppearInFirstTeam(p) &&
            !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
        )
      );
    const healthyBench = t.benchOrder
      .map((id) => career.players[id])
      .filter((p): p is Player =>
        Boolean(
          p &&
            p.teamId === tid &&
            p.rosterTier === '1군' &&
            !p.injury &&
            p.role === '타자' &&
            canPlayerAppearInFirstTeam(p) &&
            !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
        )
      );

    if (activeLineup.length >= 9 && healthyBench.length > 0) {
      const hottestBench = [...healthyBench].sort((a, b) => scoreBatter(b) - scoreBatter(a))[0];
      const hotScore = scoreBatter(hottestBench);
      const replaceable = activeLineup
        .filter((st) => {
          if (st.category !== '국내' || st.ability >= 79) return false;
          if (st.ability - hottestBench.ability > 4) return false;
          const assignedPos = t.lineupPositions[st.id] ?? st.position;
          return (
            assignedPos === 'DH' ||
            assignedPos === hottestBench.position ||
            getPositionProficiency(hottestBench, assignedPos) >= 60
          );
        })
        .sort((a, b) => scoreBatter(a) - scoreBatter(b))[0];

      if (replaceable && hotScore >= scoreBatter(replaceable) + 4.2) {
        const repIdx = t.lineupOrder.indexOf(replaceable.id);
        const benchIdx = t.benchOrder.indexOf(hottestBench.id);
        if (repIdx >= 0 && benchIdx >= 0) {
          const inheritedPos = t.lineupPositions[replaceable.id] ?? replaceable.position;
          t.lineupOrder[repIdx] = hottestBench.id;
          t.benchOrder[benchIdx] = replaceable.id;
          t.lineupPositions[hottestBench.id] = inheritedPos;
          delete t.lineupPositions[replaceable.id];
        }
      }

      // 2) 타순 재정렬: 단순 OVR 순서가 아닌 OOTP 세부 능력치·실제 성적·상대 선발·감독 전술 기반 1~9번 적합도 최적화 (수비 포지션 유지)
      const current9 = t.lineupOrder
        .map((id) => career.players[id])
        .filter((p): p is Player => Boolean(p && p.teamId === tid));
      if (current9.length === 9) {
        const fixedStarters = current9.map((p) => ({
          player: p,
          assignedPos: (t.lineupPositions[p.id] ?? p.position) as Player['position'],
        }));
        const reordered = optimizeOrderForFixedNineStarters(career, tid, fixedStarters);
        if (reordered.lineupOrder.length === 9) {
          t.lineupOrder = [...reordered.lineupOrder];
          t.lineupPositions = { ...reordered.lineupPositions };
        }
      }
      reconcileTeamLineupPositionsInPlace(career, tid);
    }

    // 3) 부진 선발 로테이션 조정 (ERA > 5.85 또는 컨디션 -2 이하 선발과 대기 SP 교체)
    const scorePitcher = (p: Player): number => {
      const arc = p.seasonArc && p.seasonArc.season === career.season
        ? (round <= halfPoint ? p.seasonArc.firstHalfDelta : p.seasonArc.secondHalfDelta)
        : 0;
      const ps = getPlayerSeasonPitcherStats(p);
      const era = ps && (ps.outs ?? 0) >= 60 ? calcERA(ps.ER, ps.outs) : null;
      const eraBonus = era !== null && Number.isFinite(era) ? Math.max(-3.5, Math.min(3.5, (4.35 - era) * 1.1)) : 0;
      return p.ability + p.form * 1.1 + eraBonus * 0.75 + arc * 0.35 - Math.max(0, p.fatigue - 60) * 0.12;
    };

    // AI 구단 5인 선발 로테이션 자동 복구 (부상·강등으로 3~4인 로테이션 고착 및 35+선발/롱릴리프 20선발 방지)
    ensureAiFiveManRotationInPlace(career, tid);

    const asiaCapForForm = getActiveKboRuleModifiers(career).asiaQuotaLimit;
    const foreignLimForm = getTeamForeignQuotaLimits(career, tid, asiaCapForForm);
    const canPromoteSpToFirst = (cand: Player): boolean => {
      if (cand.rosterTier === '1군' || cand.category === '국내') return true;
      const firstForeigns = teamPlayers.filter(
        (x) => x.rosterTier === '1군' && x.category === '외국인'
      );
      if (cand.category === '외국인') {
        if (firstForeigns.length >= foreignLimForm.maxRegular) return false;
        const roleLimit =
          foreignLimForm.maxRegular >= 4
            ? cand.role === '투수' ? 3 : 2
            : cand.role === '투수' ? 2 : 1;
        return firstForeigns.filter((x) => x.role === cand.role).length < roleLimit;
      }
      if (cand.category === '아시아쿼터') {
        const firstAsia = teamPlayers.filter(
          (x) => x.rosterTier === '1군' && x.category === '아시아쿼터'
        ).length;
        return firstAsia < foreignLimForm.maxAsiaQuota;
      }
      return true;
    };

    const rotPlayers = t.rotationOrder
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p && p.teamId === tid && p.rosterTier === '1군' && !p.injury && !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)));
    const altStarters = teamPlayers.filter(
      (p) =>
        (p.role === '투수' || (Boolean(p.isTwoWay) && p.twoWaySecondaryPosition === 'SP')) &&
        !p.injury &&
        (p.position === 'SP' || (Boolean(p.isTwoWay) && p.twoWaySecondaryPosition === 'SP')) &&
        !t.rotationOrder.includes(p.id) &&
        canPlayerAppearInFirstTeam(p) &&
        !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
        canPromoteSpToFirst(p)
    );

    if (rotPlayers.length >= 5 && altStarters.length > 0) {
      const strugglingSp = [...rotPlayers]
        .filter((p) => {
          const ps = getPlayerSeasonPitcherStats(p);
          const spEra = ps && (ps.outs ?? 0) >= 90 ? calcERA(ps.ER, ps.outs) : null;
          return p.form <= -2 || (spEra !== null && spEra >= 5.85);
        })
        .sort((a, b) => scorePitcher(a) - scorePitcher(b))[0];
      const weakestRotSp = [...rotPlayers].sort((a, b) => scorePitcher(a) - scorePitcher(b))[0];
      const bestAltSp = [...altStarters].sort((a, b) => scorePitcher(b) - scorePitcher(a))[0];

      const replaceTarget =
        strugglingSp && bestAltSp && scorePitcher(bestAltSp) >= scorePitcher(strugglingSp) + 3.0
          ? strugglingSp
          : weakestRotSp &&
              bestAltSp &&
              (bestAltSp.isTwoWay
                ? bestAltSp.ability >= weakestRotSp.ability - 1
                : bestAltSp.ability >= weakestRotSp.ability + 4)
            ? weakestRotSp
            : undefined;

      if (replaceTarget && bestAltSp) {
        const rotIdx = t.rotationOrder.indexOf(replaceTarget.id);
        if (rotIdx >= 0) {
          bestAltSp.rosterTier = '1군';
          bestAltSp.gameDayActive = true;
          bestAltSp.pitchRole = '선발';
          t.bullpenOrder = t.bullpenOrder.filter((id) => id !== bestAltSp.id);
          t.rotationOrder[rotIdx] = bestAltSp.id;
          if (replaceTarget.role === '투수') {
            replaceTarget.pitchRole = '롱릴리프';
            if (!t.bullpenOrder.includes(replaceTarget.id)) {
              t.bullpenOrder.push(replaceTarget.id);
            }
          }
        }
      }
    }
  }
}

/**
 * AI 구단의 부상 완치 핵심·외국인 선수 1군 자동 복귀 + 5선발 보장 + KBO 1군 엔트리 정원(등록 30·출장 28 / 9월 등록 34·출장 32) 준수
 */
function reconcileAiFirstTeamRosterInPlace(
  career: CareerSave,
  tid: TeamId,
  dateStr?: string
): void {
  if (tid === career.playerTeamId) return;
  const t = career.teams[tid];
  if (!t) return;

  const allTeamPlayers = Object.values(career.players).filter((p) => p.teamId === tid);

  // 1) 부상 완치된 2군 핵심·외국인 선수를 1군으로 자동 복귀 (부상 말소 후 2군 영구 고착 방지)
  const firstBatters = allTeamPlayers.filter(
    (p) => p.rosterTier === '1군' && p.role === '타자' && !p.injury
  );
  const firstPitchers = allTeamPlayers.filter(
    (p) => p.rosterTier === '1군' && p.role === '투수' && !p.injury
  );
  const minFirstBatOvr =
    firstBatters.length > 0 ? Math.min(...firstBatters.map((p) => p.ability)) : 60;
  const minFirstPitOvr =
    firstPitchers.length > 0 ? Math.min(...firstPitchers.map((p) => p.ability)) : 60;

  const isHotFuturesProspect = (p: Player): boolean => {
    if (p.age > 24 || p.potential < 74) return false;
    const fs = p.futuresStats;
    if (!fs) return false;
    if (p.role === '타자') {
      if (fs.G < 12 || fs.AB < 36) return false;
      const bb = fs.BB ?? Math.round(fs.AB * 0.09);
      const pa = Math.max(1, fs.PA ?? fs.AB + bb);
      const obp = (fs.H + bb) / pa;
      const slg = (fs.H + (fs.B2 ?? 0) + (fs.B3 ?? 0) * 2 + fs.HR * 3) / Math.max(1, fs.AB);
      return obp + slg >= 0.84;
    }
    if (fs.outs < 30) return false;
    const era = calcERA(fs.ER, fs.outs);
    return era !== null && era <= 2.95;
  };

  const asiaQuotaLimit = getActiveKboRuleModifiers(career).asiaQuotaLimit;
  const foreignLimReconcile = getTeamForeignQuotaLimits(career, tid, asiaQuotaLimit);
  const canCallupByForeignCap = (c: Player): boolean => {
    if (c.category === '국내') return true;
    const firstForeigns = allTeamPlayers.filter(
      (x) => x.rosterTier === '1군' && x.category === '외국인'
    );
    if (c.category === '외국인') {
      if (firstForeigns.length >= foreignLimReconcile.maxRegular) return false;
      const sameRoleCount = firstForeigns.filter((x) => x.role === c.role).length;
      const roleLimit =
        foreignLimReconcile.maxRegular >= 4
          ? c.role === '투수' ? 3 : 2
          : c.role === '투수' ? 2 : 1;
      return sameRoleCount < roleLimit;
    }
    if (c.category === '아시아쿼터') {
      const firstAsia = allTeamPlayers.filter(
        (x) => x.rosterTier === '1군' && x.category === '아시아쿼터'
      ).length;
      return firstAsia < foreignLimReconcile.maxAsiaQuota;
    }
    return true;
  };

  const recallCandidates = allTeamPlayers
    .filter((p) => {
      if (
        p.rosterTier !== '2군' ||
        p.injury ||
        !canPlayerAppearInFirstTeam(p) ||
        isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
      )
        return false;
      const isForeign = p.category !== '국내';
      const minSameRole = p.role === '타자' ? minFirstBatOvr : minFirstPitOvr;
      if (isForeign && p.ability >= 66) return true;
      if (p.ability >= 70) return true;
      if (isHotFuturesProspect(p) && p.ability >= minSameRole + 3) return true;
      return p.ability >= minSameRole + 4;
    })
    .sort((a, b) => b.ability - a.ability)
    .slice(0, 4);

  let recalledBatter = false;
  let recalledCount = 0;
  for (const rc of recallCandidates) {
    if (recalledCount >= 2) break;
    if (!canCallupByForeignCap(rc)) continue;
    recalledCount++;
    rc.rosterTier = '1군';
    rc.gameDayActive = true;
    if (rc.role === '투수') {
      const isNaturalSp = rc.position === 'SP' || (Boolean(rc.isTwoWay) && rc.twoWaySecondaryPosition === 'SP');
      if (isNaturalSp) {
        if (t.rotationOrder.length < 5 && !t.rotationOrder.includes(rc.id)) {
          rc.pitchRole = '선발';
          t.bullpenOrder = t.bullpenOrder.filter((id) => id !== rc.id);
          t.rotationOrder.push(rc.id);
        } else if (!t.rotationOrder.includes(rc.id)) {
          // 1) 임시로 로테이션을 채우고 있던 순수 불펜(RP/CL)이 있다면 실제 SP 복귀 시 즉시 원복
          const nonSpRotSlot = t.rotationOrder
            .map((id, idx) => ({ id, idx, pl: career.players[id] }))
            .filter(
              (x) =>
                x.pl &&
                x.pl.position !== 'SP' &&
                !(x.pl.isTwoWay && x.pl.twoWaySecondaryPosition === 'SP')
            )
            .sort((a, b) => (a.pl?.ability ?? 99) - (b.pl?.ability ?? 99))[0];
          if (nonSpRotSlot?.pl) {
            const displaced = nonSpRotSlot.pl;
            rc.pitchRole = '선발';
            t.bullpenOrder = t.bullpenOrder.filter((id) => id !== rc.id);
            t.rotationOrder[nonSpRotSlot.idx] = rc.id;
            displaced.pitchRole = displaced.position === 'CL' ? '마무리' : '중간계투';
            if (!t.bullpenOrder.includes(displaced.id)) t.bullpenOrder.push(displaced.id);
          } else {
            // 2) 기존 5선발 중 최약체보다 명확히 우위(+3)이면 로테이션 복귀
            const weakestIdx = t.rotationOrder
              .map((id, idx) => ({ id, idx, ovr: career.players[id]?.ability ?? 99 }))
              .sort((a, b) => a.ovr - b.ovr)[0];
            if (weakestIdx && rc.ability >= weakestIdx.ovr + 3) {
              const displaced = career.players[weakestIdx.id];
              rc.pitchRole = '선발';
              t.bullpenOrder = t.bullpenOrder.filter((id) => id !== rc.id);
              t.rotationOrder[weakestIdx.idx] = rc.id;
              if (displaced) {
                displaced.pitchRole = '롱릴리프';
                if (!t.bullpenOrder.includes(displaced.id)) t.bullpenOrder.push(displaced.id);
              }
            } else {
              rc.pitchRole = '롱릴리프';
              if (!t.bullpenOrder.includes(rc.id)) t.bullpenOrder.push(rc.id);
            }
          }
        }
      } else {
        if (rc.pitchRole === '선발' || !rc.pitchRole) {
          rc.pitchRole = rc.ability >= 76 ? '필승조' : '중간계투';
        }
        if (!t.bullpenOrder.includes(rc.id) && !t.rotationOrder.includes(rc.id)) {
          t.bullpenOrder.unshift(rc.id);
        }
      }
    } else {
      if (!t.lineupOrder.includes(rc.id) && !t.benchOrder.includes(rc.id)) {
        t.benchOrder.unshift(rc.id);
      }
      recalledBatter = true;
    }
  }

  if (recalledBatter) {
    const opt = optimizeBattingLineup(career, tid);
    if (opt.lineupOrder.length === 9) {
      const starterSet = new Set(opt.lineupOrder);
      t.lineupOrder = [...opt.lineupOrder];
      t.lineupPositions = { ...opt.lineupPositions };
      t.benchOrder = allTeamPlayers
        .filter((p) => p.role === '타자' && p.rosterTier === '1군' && !p.injury && !starterSet.has(p.id))
        .sort((a, b) => b.ability - a.ability)
        .map((p) => p.id);
    }
  }

  // 2) 5인 선발 로테이션 정원 보장
  ensureAiFiveManRotationInPlace(career, tid);

  // 3) KBO 공식 1군 등록 정원(30명 / 9월 확대 34명) 관리:
  //    빈 자리에 2군 핵심 유망주를 자동 콜업 (2군 최소 10명 유지)
  const firstLimits = getKboFirstTeamLimits(career, dateStr);
  const cap = firstLimits.maxRegistered;
  const targetMaxPitchers = firstLimits.isExpandedPeriod ? 17 : 15;
  const targetMaxBatters = firstLimits.isExpandedPeriod ? 17 : 15;

  const spareFutures = allTeamPlayers.filter((p) => p.rosterTier === '2군').length - 10;
  if (spareFutures > 0) {
    const activeNow = allTeamPlayers.filter((p) => p.rosterTier === '1군');
    const openSlots = Math.min(cap - activeNow.length, spareFutures);
    if (openSlots > 0) {
      let curPit = activeNow.filter((p) => p.role === '투수').length;
      let curBat = activeNow.filter((p) => p.role === '타자').length;
      const septPool = allTeamPlayers
        .filter(
          (p) =>
            p.rosterTier === '2군' &&
            !p.injury &&
            canPlayerAppearInFirstTeam(p) &&
            !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
            (p.age <= 25 || p.ability >= 65)
        )
        .sort((a, b) => {
          const scoreA =
            a.ability +
            (a.age <= 24 ? (a.potential - a.ability) * 0.45 + 4 : 0) +
            (isHotFuturesProspect(a) ? 6 : 0);
          const scoreB =
            b.ability +
            (b.age <= 24 ? (b.potential - b.ability) * 0.45 + 4 : 0) +
            (isHotFuturesProspect(b) ? 6 : 0);
          return scoreB - scoreA;
        });

      let added = 0;
      for (const sp of septPool) {
        if (added >= openSlots) break;
        if (!canCallupByForeignCap(sp)) continue;
        if (sp.role === '투수' && curPit >= targetMaxPitchers) continue;
        if (sp.role === '타자' && curBat >= targetMaxBatters) continue;
        sp.rosterTier = '1군';
        sp.gameDayActive = false; // 출장 여부는 아래 출장 정원 정리에서 결정
        if (sp.role === '투수') {
          if (!t.rotationOrder.includes(sp.id) && !t.bullpenOrder.includes(sp.id)) {
            sp.pitchRole = sp.pitchRole === '선발' ? '롱릴리프' : (sp.pitchRole ?? '추격조');
            t.bullpenOrder.push(sp.id);
          }
          curPit++;
        } else {
          if (!t.lineupOrder.includes(sp.id) && !t.benchOrder.includes(sp.id)) {
            t.benchOrder.push(sp.id);
          }
          curBat++;
        }
        added++;
      }
    }
  }

  let guard = 0;
  while (guard < 20) {
    guard++;
    const activeFirst = allTeamPlayers.filter(
      (p) => p.rosterTier === '1군' && !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
    );
    if (activeFirst.length <= cap) break;

    const actBat = activeFirst.filter((p) => p.role === '타자');
    const actPit = activeFirst.filter((p) => p.role === '투수');
    const preferPitcher =
      actPit.length > targetMaxPitchers || (actBat.length <= targetMaxBatters - 2 && actPit.length > 11);

    const protectedIds = new Set<string>([...t.lineupOrder, ...t.rotationOrder]);
    const pickDemote = (pool: Player[]): Player | undefined =>
      pool
        .filter(
          (p) =>
            !protectedIds.has(p.id) &&
            !isPlayerOnNationalTeamDuty(p, career.gamesPlayed) &&
            p.pitchRole !== '마무리' &&
            p.pitchRole !== '셋업맨'
        )
        .sort((a, b) => {
          const foreignPenA = a.category !== '국내' ? 24 : 0;
          const foreignPenB = b.category !== '국내' ? 24 : 0;
          const starterPenA = a.ability >= 74 ? 10 : 0;
          const starterPenB = b.ability >= 74 ? 10 : 0;
          return a.ability + foreignPenA + starterPenA - (b.ability + foreignPenB + starterPenB);
        })[0];

    const demote =
      (preferPitcher ? pickDemote(actPit) : pickDemote(actBat)) ??
      (preferPitcher ? pickDemote(actBat) : pickDemote(actPit));
    if (!demote) break;

    demote.rosterTier = '2군';
    demote.gameDayActive = false;
    t.benchOrder = t.benchOrder.filter((id) => id !== demote.id);
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== demote.id);
    t.lineupOrder = t.lineupOrder.filter((id) => id !== demote.id);
    t.rotationOrder = t.rotationOrder.filter((id) => id !== demote.id);
    if (t.lineupPositions) delete t.lineupPositions[demote.id];
  }

  // 4) AI 구단 9명 선발 타순 및 9포지션 유일성 상시 보장 (부상·콜업·말소 후 포지션 중복 방지)
  reconcileTeamLineupPositionsInPlace(career, tid);

  // 5) 등록 선수 중 당일 출장 명단을 출장 정원(28명 / 9월 32명)에 맞춤
  normalizeGameDayActiveInPlace(career, tid, {
    fill: true,
    dateIso: dateStr,
    isUnavailable: (p) => isPlayerOnNationalTeamDuty(p, career.gamesPlayed),
  });
}

/**
 * AI 구단의 5인 선발 로테이션 정원을 상시 유지 (결원 발생 시 1군 롱릴리프/2군 SP 우선 보충)
 */
function ensureAiFiveManRotationInPlace(career: CareerSave, tid: TeamId): void {
  if (tid === career.playerTeamId) return;
  const t = career.teams[tid];
  if (!t) return;

  const isStarterEligibleRole = (p: Player): boolean =>
    p.role === '투수' || (Boolean(p.isTwoWay) && p.twoWaySecondaryPosition === 'SP');
  const isNaturalStarterPitcher = (p: Player): boolean =>
    p.position === 'SP' || (Boolean(p.isTwoWay) && p.twoWaySecondaryPosition === 'SP');

  const asiaCapRot = getActiveKboRuleModifiers(career).asiaQuotaLimit;
  const foreignLimRot = getTeamForeignQuotaLimits(career, tid, asiaCapRot);
  const canPromoteRotCandidate = (cand: Player): boolean => {
    if (cand.rosterTier === '1군' || cand.category === '국내') return true;
    const teamFirst = Object.values(career.players).filter(
      (x) => x.teamId === tid && x.rosterTier === '1군'
    );
    if (cand.category === '외국인') {
      const firstForeigns = teamFirst.filter((x) => x.category === '외국인');
      if (firstForeigns.length >= foreignLimRot.maxRegular) return false;
      const roleLimit =
        foreignLimRot.maxRegular >= 4
          ? cand.role === '투수' ? 3 : 2
          : cand.role === '투수' ? 2 : 1;
      return firstForeigns.filter((x) => x.role === cand.role).length < roleLimit;
    }
    if (cand.category === '아시아쿼터') {
      return teamFirst.filter((x) => x.category === '아시아쿼터').length < foreignLimRot.maxAsiaQuota;
    }
    return true;
  };

  // 부상·2군·이적 등으로 비활성화된 선발 ID 정리 (타자 등록 투타겸업 SP 보존)
  t.rotationOrder = t.rotationOrder.filter((id) => {
    const sp = career.players[id];
    return Boolean(
      sp &&
        sp.teamId === tid &&
        isStarterEligibleRole(sp) &&
        sp.rosterTier === '1군' &&
        !sp.injury &&
        canPlayerAppearInFirstTeam(sp) &&
        !isPlayerOnNationalTeamDuty(sp, career.gamesPlayed)
    );
  });

  // 1) 로테이션에 임시 편입된 순수 불펜(RP/CL)이 있고, 1군/2군에 건강한 자연 선발(SP)이 있으면 즉시 본래 불펜으로 복귀시키고 SP 투입
  const currentRotSet = new Set(t.rotationOrder);
  const availableNaturalSps = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === tid &&
        isStarterEligibleRole(p) &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !p.injury &&
        !currentRotSet.has(p.id) &&
        isNaturalStarterPitcher(p) &&
        canPlayerAppearInFirstTeam(p) &&
        !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
    )
    .sort(
      (a, b) =>
        b.ability + (b.rosterTier === '1군' ? 4 : 0) + b.form * 0.8 -
        (a.ability + (a.rosterTier === '1군' ? 4 : 0) + a.form * 0.8)
    );

  for (let i = 0; i < t.rotationOrder.length && availableNaturalSps.length > 0; i++) {
    const curSp = career.players[t.rotationOrder[i]];
    if (!curSp || isNaturalStarterPitcher(curSp)) continue;
    const repIdx = availableNaturalSps.findIndex((cand) => canPromoteRotCandidate(cand));
    if (repIdx < 0) break;
    const [replacementSp] = availableNaturalSps.splice(repIdx, 1);
    replacementSp.rosterTier = '1군';
    replacementSp.gameDayActive = true;
    replacementSp.pitchRole = '선발';
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== replacementSp.id);
    t.rotationOrder[i] = replacementSp.id;
    currentRotSet.delete(curSp.id);
    currentRotSet.add(replacementSp.id);
    if (curSp.role === '투수') {
      curSp.pitchRole = curSp.position === 'CL' ? '마무리' : '중간계투';
      if (!t.bullpenOrder.includes(curSp.id)) {
        t.bullpenOrder.push(curSp.id);
      }
    }
  }

  if (t.rotationOrder.length >= 5) {
    // AI 구단 1군 투타겸업 선발투수(SP)가 불펜/타선 대기 중이고 기존 최약체 선발과 경쟁력이 맞먹으면 로테이션에 승격
    const idleTwoWaySp = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === tid &&
          isStarterEligibleRole(p) &&
          p.isTwoWay &&
          isNaturalStarterPitcher(p) &&
          p.rosterTier === '1군' &&
          !p.injury &&
          !t.rotationOrder.includes(p.id) &&
          canPlayerAppearInFirstTeam(p) &&
          !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
      )
      .sort((a, b) => b.ability - a.ability)[0];
    if (idleTwoWaySp) {
      const weakestSlot = t.rotationOrder
        .map((id, idx) => ({ id, idx, pl: career.players[id] }))
        .filter((x) => x.pl && !x.pl.isTwoWay)
        .sort((a, b) => (a.pl?.ability ?? 99) - (b.pl?.ability ?? 99))[0];
      if (weakestSlot?.pl && idleTwoWaySp.ability >= weakestSlot.pl.ability - 2) {
        idleTwoWaySp.gameDayActive = true;
        idleTwoWaySp.pitchRole = '선발';
        t.bullpenOrder = t.bullpenOrder.filter((id) => id !== idleTwoWaySp.id);
        t.rotationOrder[weakestSlot.idx] = idleTwoWaySp.id;
        if (weakestSlot.pl.role === '투수') {
          weakestSlot.pl.pitchRole = '롱릴리프';
          if (!t.bullpenOrder.includes(weakestSlot.pl.id)) {
            t.bullpenOrder.push(weakestSlot.pl.id);
          }
        }
      }
    }
    return;
  }

  // 2) 5인 미만 로테이션 보충: 1순위 = 구단 내 모든 건강한 자연 SP(1군/2군), 2순위(비상) = 비필승조 롱릴리프/고체력 투수
  const rotSet = new Set(t.rotationOrder);
  const naturalSpCandidates = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === tid &&
        isStarterEligibleRole(p) &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !p.injury &&
        !rotSet.has(p.id) &&
        isNaturalStarterPitcher(p) &&
        canPlayerAppearInFirstTeam(p) &&
        !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
    )
    .sort(
      (a, b) =>
        b.ability + (b.rosterTier === '1군' ? 4 : 0) + b.form * 0.8 -
        (a.ability + (a.rosterTier === '1군' ? 4 : 0) + a.form * 0.8)
    );

  const emergencyRelieverCandidates = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === tid &&
        p.role === '투수' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !p.injury &&
        !rotSet.has(p.id) &&
        !isNaturalStarterPitcher(p) &&
        p.position !== 'CL' &&
        p.pitchRole !== '마무리' &&
        p.pitchRole !== '셋업맨' &&
        p.pitchRole !== '필승조' &&
        canPlayerAppearInFirstTeam(p) &&
        !isPlayerOnNationalTeamDuty(p, career.gamesPlayed)
    )
    .sort((a, b) => {
      const emergScore = (x: Player): number => {
        const isLong = x.pitchRole === '롱릴리프' ? 14 : 0;
        const stamina = x.ootpRatings?.pitching?.stamina ?? x.v18Ratings?.pitching?.stamina_proxy ?? 45;
        return x.ability * 0.65 + isLong + stamina * 0.45 + x.form * 0.6;
      };
      return emergScore(b) - emergScore(a);
    });

  for (const cand of naturalSpCandidates) {
    if (t.rotationOrder.length >= 5) break;
    if (!canPromoteRotCandidate(cand)) continue;
    cand.rosterTier = '1군';
    cand.gameDayActive = true;
    cand.pitchRole = '선발';
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== cand.id);
    t.rotationOrder.push(cand.id);
    rotSet.add(cand.id);
  }
  // 자연 선발(SP)이 4인 이상 건재하면 일시적 5선발 부상 시에도 순수 불펜(RP/CL)을 로테이션에 강제 편입하지 않고 4선발로 순환
  for (const cand of emergencyRelieverCandidates) {
    if (t.rotationOrder.length >= 4) break;
    if (!canPromoteRotCandidate(cand)) continue;
    cand.rosterTier = '1군';
    cand.gameDayActive = true;
    cand.pitchRole = '선발';
    t.bullpenOrder = t.bullpenOrder.filter((id) => id !== cand.id);
    t.rotationOrder.push(cand.id);
    rotSet.add(cand.id);
  }
}

function getTeamPitchingPlan(
  career: CareerSave,
  teamId: TeamId,
  round: number,
  date: string,
  isPostseason = false,
  isDoubleheaderGame2 = false
): PitcherGamePlan {
  const onNtDuty = (p: Player) => !isPostseason && isPlayerOnNationalTeamDuty(p, career.gamesPlayed);
  return buildRealisticPitchingPlan(career, teamId, round, date, {
    isPostseason,
    isDoubleheaderGame2,
    isOnNationalDuty: onNtDuty,
  });
}

function getTeamCoachingProfile(career: CareerSave, teamId: TeamId): {
  battingEdge: number;
  pitchingEdge: number;
  hitCoachBonus: number;
  pitchCoachBonus: number;
  managerBonus: number;
  tacticalStyle: string;
  sendHomeAdj: number;
  situationalRunAdj: number;
  stealAdj: number;
  firstToThirdAdj: number;
} {
  const staff = career.coaches[teamId] ?? [];
  const manager = staff.find((c) => c.role === '감독');
  const pitchCoach = staff.find((c) => c.role === '투수코치');
  const hitCoach = staff.find((c) => c.role === '타격코치');
  const batteryCoach = staff.find((c) => c.role === '배터리코치');
  const defenseCoach = staff.find((c) => c.role === '수비코치');

  // Detailed sub-ratings across all 5 roles
  const mgrTactics = manager?.subRatings?.tactics ?? manager?.tacticalRating ?? manager?.ability ?? 75;
  const mgrLineup = manager?.subRatings?.lineupMgmt ?? manager?.ability ?? 75;
  const mgrPitchChg = manager?.subRatings?.pitchingChange ?? manager?.ability ?? 75;
  const mgrLead = manager?.subRatings?.leadership ?? manager?.ability ?? 75;

  const pitStuff = pitchCoach?.subRatings?.stuffCoaching ?? pitchCoach?.ability ?? 75;
  const pitCtrl = pitchCoach?.subRatings?.controlCoaching ?? pitchCoach?.ability ?? 75;
  const pitDev = pitchCoach?.subRatings?.development ?? pitchCoach?.developmentRating ?? pitchCoach?.ability ?? 75;
  const pitCond = pitchCoach?.subRatings?.conditionMgmt ?? pitchCoach?.ability ?? 75;

  const hitContact = hitCoach?.subRatings?.contactCoaching ?? hitCoach?.ability ?? 75;
  const hitPower = hitCoach?.subRatings?.powerCoaching ?? hitCoach?.ability ?? 75;
  const hitEye = hitCoach?.subRatings?.eyeCoaching ?? hitCoach?.ability ?? 75;
  const hitSlump = hitCoach?.subRatings?.slumpCare ?? hitCoach?.developmentRating ?? hitCoach?.ability ?? 75;

  const batFraming = batteryCoach?.subRatings?.framing ?? batteryCoach?.ability ?? 75;
  const batCall = batteryCoach?.subRatings?.pitchCalling ?? batteryCoach?.ability ?? 75;
  const batDef = batteryCoach?.subRatings?.catcherDefense ?? batteryCoach?.ability ?? 75;

  const defInf = defenseCoach?.subRatings?.infieldDefense ?? defenseCoach?.ability ?? 75;
  const defOut = defenseCoach?.subRatings?.outfieldDefense ?? defenseCoach?.ability ?? 75;
  const defErr = defenseCoach?.subRatings?.errorReduction ?? defenseCoach?.ability ?? 75;
  const defRun = defenseCoach?.subRatings?.baseRunning ?? defenseCoach?.ability ?? 75;

  const mgrBatEff = manager ? ((mgrTactics + mgrLineup) / 2 - 75) * 0.022 : -0.22;
  const mgrPitEff = manager ? ((mgrTactics + mgrPitchChg) / 2 - 75) * 0.022 : -0.22;
  const hitEff = hitCoach ? ((hitContact + hitPower + hitEye) / 3 - 75) * 0.032 : -0.25;
  const pitEff = pitchCoach ? ((pitStuff + pitCtrl + pitCond) / 3 - 75) * 0.032 : -0.25;
  const batteryEff = batteryCoach ? ((batFraming + batCall + batDef) / 3 - 75) * 0.020 : -0.10;
  const defensePitEff = defenseCoach ? ((defInf + defOut + defErr) / 3 - 75) * 0.020 : -0.10;
  const defenseBatEff = defenseCoach ? (defRun - 75) * 0.012 : 0;

  // QC·3루·주루코치: 능력치 75 기준 소폭 보정, 공석이면 0 (전 구단 동일)
  const qcCoach = staff.find((c) => c.role === 'QC코치');
  const thirdCoach = staff.find((c) => c.role === '3루코치');
  const runCoach = staff.find((c) => c.role === '주루코치');
  const subOf = (c: Coach | undefined, k: keyof NonNullable<Coach['subRatings']>) => c?.subRatings?.[k] ?? c?.ability ?? 75;
  const qcBatEff = ((subOf(qcCoach, 'dataAnalysis') + subOf(qcCoach, 'feedbackCoaching')) / 2 - 75) * 0.008;
  const qcPitEff = ((subOf(qcCoach, 'opponentScouting') + subOf(qcCoach, 'gamePrep')) / 2 - 75) * 0.008;
  const runProb = (a: number, b: number) => Math.max(-0.03, Math.min(0.03, ((a + b) / 2 - 75) * 0.0015));

  const style = manager?.tacticalStyle ?? '밸런스';
  const styleBatAdj = style === '빅볼·공격야구' ? 0.25 : style === '스몰볼·기동력' ? 0.12 : 0;
  const stylePitAdj = style === '투수전·불펜운용' ? 0.28 : style === '스몰볼·기동력' ? 0.10 : 0;
  const devAdj = style === '육성·데이터' ? 0.10 : 0;

  const clampEdge = (v: number) => Math.max(-1.6, Math.min(1.6, v));

  return {
    battingEdge: clampEdge(mgrBatEff + hitEff + defenseBatEff + qcBatEff + styleBatAdj),
    pitchingEdge: clampEdge(mgrPitEff + pitEff + batteryEff + defensePitEff + qcPitEff + stylePitAdj),
    hitCoachBonus: (hitCoach ? (hitSlump - 75) * 0.038 : 0) + devAdj,
    pitchCoachBonus: (pitchCoach ? (pitDev - 75) * 0.038 : 0) + devAdj,
    managerBonus: (manager ? (mgrLead - 75) * 0.022 : 0) + devAdj,
    tacticalStyle: style,
    sendHomeAdj: runProb(subOf(thirdCoach, 'sendJudgment'), subOf(thirdCoach, 'advanceRunning')),
    situationalRunAdj: runProb(subOf(thirdCoach, 'situationAwareness'), subOf(thirdCoach, 'signExecution')),
    stealAdj: runProb(subOf(runCoach, 'stealCoaching'), subOf(runCoach, 'startRead')),
    firstToThirdAdj: runProb(subOf(runCoach, 'leadCoaching'), subOf(runCoach, 'runningTechnique')),
  };
}

/** 트레이닝코치 효과: 부상 확률·부상 기간 배율, 일일 피로 회복 가산 (공석이면 1 · 1 · 0, 전 구단 동일) */
export function getTrainingCoachEffect(
  career: CareerSave,
  teamId: TeamId
): { injuryRiskMult: number; injuryDaysMult: number; fatigueRecoveryBonus: number } {
  const c = (career.coaches[teamId] ?? []).find((x) => x.role === '트레이닝코치');
  if (!c) return { injuryRiskMult: 1, injuryDaysMult: 1, fatigueRecoveryBonus: 0 };
  const v = (k: keyof NonNullable<Coach['subRatings']>) => c.subRatings?.[k] ?? c.ability;
  const bound = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
  return {
    injuryRiskMult: bound(1 - ((v('injuryPrevention') + v('strengthTraining')) / 2 - 75) * 0.008, 0.85, 1.08),
    injuryDaysMult: bound(1 - (v('rehabMgmt') - 75) * 0.006, 0.88, 1.06),
    fatigueRecoveryBonus: bound(Math.round((v('fatigueRecovery') - 75) * 0.15), 0, 2),
  };
}

export function verifyGameBoxscoreIntegrity(game: GameRecord): { valid: boolean; issues: string[] } {
  if (!game.boxscore) {
    return { valid: false, issues: ['박스스코어 데이터 미포함 (원자료 부분 기록)'] };
  }
  const issues: string[] = [];
  const { awayBatters, homeBatters, awayPitchers, homePitchers } = game.boxscore;

  const sumAwayH = awayBatters.reduce((s, b) => s + b.H, 0);
  const sumHomeH = homeBatters.reduce((s, b) => s + b.H, 0);
  const sumAwayR = awayBatters.reduce((s, b) => s + b.R, 0);
  const sumHomeR = homeBatters.reduce((s, b) => s + b.R, 0);
  const sumAwayRBI = awayBatters.reduce((s, b) => s + b.RBI, 0);
  const sumHomeRBI = homeBatters.reduce((s, b) => s + b.RBI, 0);
  const sumAwayHR = awayBatters.reduce((s, b) => s + b.HR, 0);
  const sumHomeHR = homeBatters.reduce((s, b) => s + b.HR, 0);

  if (game.awayHits !== null && sumAwayH !== game.awayHits) {
    issues.push(`원정 안타 불일치 (${sumAwayH} vs ${game.awayHits})`);
  }
  if (game.homeHits !== null && sumHomeH !== game.homeHits) {
    issues.push(`홈 안타 불일치 (${sumHomeH} vs ${game.homeHits})`);
  }
  if (sumAwayR !== game.awayRuns) {
    issues.push(`원정 득점 불일치 (${sumAwayR} vs ${game.awayRuns})`);
  }
  if (sumHomeR !== game.homeRuns) {
    issues.push(`홈 득점 불일치 (${sumHomeR} vs ${game.homeRuns})`);
  }
  if (sumAwayRBI > game.awayRuns) {
    issues.push(`원정 타점 합계 초과 (${sumAwayRBI} > ${game.awayRuns})`);
  }
  if (sumHomeRBI > game.homeRuns) {
    issues.push(`홈 타점 합계 초과 (${sumHomeRBI} > ${game.homeRuns})`);
  }

  for (const b of [...awayBatters, ...homeBatters]) {
    if (b.B2 + b.B3 + b.HR > b.H) {
      issues.push(`${b.name} 장타 합(${b.B2 + b.B3 + b.HR}) > 안타(${b.H})`);
    }
  }
  for (const [label, sideBatters] of [
    ['원정', awayBatters],
    ['홈', homeBatters],
  ] as const) {
    const seen = new Set<string>();
    for (const b of sideBatters) {
      if (seen.has(b.playerId)) {
        issues.push(`${label} 타자 중복 출전/재출전 위반 (${b.name})`);
      }
      seen.add(b.playerId);
    }
  }

  const sumAwayBatSO = awayBatters.reduce((s, b) => s + b.SO, 0);
  const sumHomeBatSO = homeBatters.reduce((s, b) => s + b.SO, 0);
  const sumAwayBatBB = awayBatters.reduce((s, b) => s + b.BB, 0);
  const sumHomeBatBB = homeBatters.reduce((s, b) => s + b.BB, 0);

  const sumAwayPitH = awayPitchers.reduce((s, p) => s + p.H, 0);
  const sumHomePitH = homePitchers.reduce((s, p) => s + p.H, 0);
  const sumAwayPitR = awayPitchers.reduce((s, p) => s + p.R, 0);
  const sumHomePitR = homePitchers.reduce((s, p) => s + p.R, 0);
  const sumAwayPitHR = awayPitchers.reduce((s, p) => s + p.HR, 0);
  const sumHomePitHR = homePitchers.reduce((s, p) => s + p.HR, 0);
  const sumAwayPitSO = awayPitchers.reduce((s, p) => s + p.SO, 0);
  const sumHomePitSO = homePitchers.reduce((s, p) => s + p.SO, 0);
  const sumAwayPitBB = awayPitchers.reduce((s, p) => s + p.BB, 0);
  const sumHomePitBB = homePitchers.reduce((s, p) => s + p.BB, 0);

  if (sumAwayPitH !== sumHomeH) {
    issues.push(`원정 투수 피안타(${sumAwayPitH}) != 홈 타선 안타(${sumHomeH})`);
  }
  if (sumHomePitH !== sumAwayH) {
    issues.push(`홈 투수 피안타(${sumHomePitH}) != 원정 타선 안타(${sumAwayH})`);
  }
  if (sumAwayPitR !== game.homeRuns) {
    issues.push(`원정 투수 실점(${sumAwayPitR}) != 홈 득점(${game.homeRuns})`);
  }
  if (sumHomePitR !== game.awayRuns) {
    issues.push(`홈 투수 실점(${sumHomePitR}) != 원정 득점(${game.awayRuns})`);
  }
  if (sumAwayPitHR !== sumHomeHR) {
    issues.push(`원정 투수 피홈런(${sumAwayPitHR}) != 홈 타선 홈런(${sumHomeHR})`);
  }
  if (sumHomePitHR !== sumAwayHR) {
    issues.push(`홈 투수 피홈런(${sumHomePitHR}) != 원정 타선 홈런(${sumAwayHR})`);
  }
  if (sumAwayPitSO !== sumHomeBatSO) {
    issues.push(`원정 투수 탈삼진(${sumAwayPitSO}) != 홈 타선 삼진(${sumHomeBatSO})`);
  }
  if (sumHomePitSO !== sumAwayBatSO) {
    issues.push(`홈 투수 탈삼진(${sumHomePitSO}) != 원정 타선 삼진(${sumAwayBatSO})`);
  }
  if (sumAwayPitBB !== sumHomeBatBB) {
    issues.push(`원정 투수 볼넷(${sumAwayPitBB}) != 홈 타선 볼넷(${sumHomeBatBB})`);
  }
  if (sumHomePitBB !== sumAwayBatBB) {
    issues.push(`홈 투수 볼넷(${sumHomePitBB}) != 원정 타선 볼넷(${sumAwayBatBB})`);
  }
  for (const pt of [...awayPitchers, ...homePitchers]) {
    if (pt.ER > pt.R) {
      issues.push(`${pt.name} 자책(${pt.ER}) > 실점(${pt.R})`);
    }
  }

  if (game.innings) {
    const awayInnSum = game.innings.away.reduce((s, x) => s + x, 0);
    const homeInnSum = game.innings.home.reduce<number>((s, x) => s + (x ?? 0), 0);
    if (awayInnSum !== game.awayRuns) {
      issues.push(`원정 이닝별 득점 합(${awayInnSum}) != 최종 점수(${game.awayRuns})`);
    }
    if (homeInnSum !== game.homeRuns) {
      issues.push(`홈 이닝별 득점 합(${homeInnSum}) != 최종 점수(${game.homeRuns})`);
    }
    const awayHalfInnings = game.innings.away.length;
    const homeHalfInnings = game.innings.home.filter((x) => x !== null).length;
    const awayPitOuts = awayPitchers.reduce((s, p) => s + p.outs, 0);
    const homePitOuts = homePitchers.reduce((s, p) => s + p.outs, 0);
    // 끝내기 승리(홈팀 말 공격 중 승리 종료) 시 마지막 이닝 아웃카운트는 0~2아웃까지 정상
    const homeWalkOffPossible = game.winner === game.homeTeam && homeHalfInnings >= 9;
    const minAwayPitOuts = homeWalkOffPossible ? (homeHalfInnings - 1) * 3 : homeHalfInnings * 3;
    if (awayPitOuts < minAwayPitOuts || awayPitOuts > homeHalfInnings * 3) {
      issues.push(`원정 투수 아웃카운트(${awayPitOuts}) 범위 오류 (${minAwayPitOuts}..${homeHalfInnings * 3})`);
    }
    if (homePitOuts !== awayHalfInnings * 3) {
      issues.push(`홈 투수 아웃카운트(${homePitOuts}) != ${awayHalfInnings * 3}`);
    }
  }

  return { valid: issues.length === 0, issues };
}

function buildBatterPlanFromLockedSlots(
  career: CareerSave,
  teamId: TeamId,
  lockedSlots: LockedGameLineupSlot[],
  isPostseason: boolean,
  isOnNationalDuty: (p: Player) => boolean
): GameBatterPlan | null {
  if (!lockedSlots || lockedSlots.length !== 9) return null;
  const starters: GameStarterSlot[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < lockedSlots.length; i++) {
    const slot = lockedSlots[i];
    const p = career.players[slot.playerId];
    if (
      !p ||
      p.teamId !== teamId ||
      p.rosterTier !== '1군' ||
      (p.role !== '타자' && !isTwoWayAutoDual(p)) ||
      p.injury ||
      !canPlayerAppearInFirstTeam(p) ||
      isOnNationalDuty(p) ||
      (isPostseason && p.postseasonIneligibleSeason === career.season) ||
      usedIds.has(p.id)
    ) {
      return null;
    }
    starters.push({
      player: p,
      position: slot.position,
      battingOrder: i + 1,
    });
    usedIds.add(p.id);
  }

  const bench = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === teamId &&
        p.role === '타자' &&
        p.rosterTier === '1군' &&
        !usedIds.has(p.id) &&
        !p.injury &&
        canPlayerAppearInFirstTeam(p) &&
        !isOnNationalDuty(p) &&
        !(isPostseason && p.postseasonIneligibleSeason === career.season)
    )
    .sort((a, b) => b.ability + b.form * 1.5 - (a.ability + a.form * 1.5));

  return {
    starters,
    bench,
    rotationNotes: [],
  };
}

function applyLockedStarterOverride(
  career: CareerSave,
  teamId: TeamId,
  plan: PitcherGamePlan,
  lockedStarterId: string,
  lockedUsageType: PitcherGamePlan['starterUsageType'],
  date: string,
  round: number,
  prevNextStarterIdx: number,
  isPostseason: boolean
): PitcherGamePlan {
  if (plan.starter.id === lockedStarterId) return plan;
  const lockedSp = career.players[lockedStarterId];
  const canUseLockedTier =
    lockedSp?.rosterTier === '1군' ||
    (!isPostseason &&
      lockedSp?.rosterTier === '2군' &&
      lockedUsageType !== '정규선발');
  if (
    !lockedSp ||
    lockedSp.teamId !== teamId ||
    (lockedSp.role !== '투수' && !isTwoWayAutoDual(lockedSp)) ||
    lockedSp.injury ||
    !canUseLockedTier ||
    isMilitaryServing(lockedSp.militaryStatus) ||
    Boolean(lockedSp.overseasTrainingLocation) ||
    (!isPostseason && isPlayerOnNationalTeamDuty(lockedSp, career.gamesPlayed)) ||
    (isPostseason && lockedSp.postseasonIneligibleSeason === career.season)
  ) {
    return plan;
  }
  // 직전 경기(또는 더블헤더 1차전)에서 이미 선발 등판한 투수는 잠금 플랜이라도 2경기 연속 선발 차단
  const lastStart = getLastStartInfo(lockedSp, date, round);
  if (lastStart.startedImmediatelyBefore) {
    return plan;
  }

  // 잠금 선발 적용 시 nextStarterIdx가 잠금 선발 본인에게 멈춰 다음 경기에 2연속 선발되는 오류 방지
  const tState = career.teams[teamId];
  if (tState) {
    const isOnNtDuty = (p: Player) => !isPostseason && isPlayerOnNationalTeamDuty(p, career.gamesPlayed);
    const rawRot = tState.rotationOrder
      .map((id) => career.players[id])
      .filter(
        (p): p is Player =>
          Boolean(
            p &&
              p.teamId === teamId &&
              p.rosterTier === '1군' &&
              isPitcherEligibleForGame(career, p, isPostseason, isOnNtDuty)
          )
      );
    const rawRotIds = new Set(rawRot.map((p) => p.id));
    const autoDualStarters = Object.values(career.players).filter(
      (p) =>
        p.teamId === teamId &&
        p.rosterTier === '1군' &&
        isPitcherEligibleForGame(career, p, isPostseason, isOnNtDuty) &&
        isTwoWayAutoDual(p) &&
        !rawRotIds.has(p.id) &&
        (p.position === 'SP' || p.twoWaySecondaryPosition === 'SP' || p.pitchRole === '선발') &&
        (teamId === career.playerTeamId || p.ability >= 66)
    );
    for (const twp of autoDualStarters) {
      if (rawRot.length >= 6) {
        let weakestIdx = -1;
        for (let i = rawRot.length - 1; i >= 0; i--) {
          if (!isTwoWayAutoDual(rawRot[i])) {
            if (weakestIdx < 0 || rawRot[i].ability < rawRot[weakestIdx].ability) {
              weakestIdx = i;
            }
          }
        }
        if (weakestIdx >= 0) {
          rawRot[weakestIdx] = twp;
          rawRotIds.add(twp.id);
        }
      } else {
        rawRot.push(twp);
        rawRotIds.add(twp.id);
      }
    }
    const maxRegRot =
      rawRot.some((p) => isTwoWayAutoDual(p)) ||
      (teamId === career.playerTeamId && tState.rotationOrder.length >= 6)
        ? 6
        : 5;
    const effRot = isPostseason
      ? rawRot.slice(0, Math.min(4, Math.max(3, rawRot.length)))
      : rawRot.slice(0, maxRegRot);
    const fullRotLen = tState.rotationOrder.length;
    const lockedFullIdx = tState.rotationOrder.indexOf(lockedSp.id);
    const lockedIdx = effRot.findIndex((p) => p.id === lockedSp.id);
    if (lockedFullIdx >= 0 && fullRotLen > 0) {
      tState.nextStarterIdx = (lockedFullIdx + 1) % fullRotLen;
    } else if (lockedIdx >= 0 && effRot.length > 0) {
      tState.nextStarterIdx = (lockedIdx + 1) % effRot.length;
    } else if (fullRotLen > 0) {
      // 비로테이션 임시/대체선발 잠금 적용 시 정규 로테이션 순번은 기존 값 보존
      tState.nextStarterIdx = ((prevNextStarterIdx % fullRotLen) + fullRotLen) % fullRotLen;
    } else if (effRot.length > 0) {
      tState.nextStarterIdx = ((prevNextStarterIdx % effRot.length) + effRot.length) % effRot.length;
    }
  }

  const nextRelievers = plan.relievers.filter((r) => r.id !== lockedSp.id);
  return {
    ...plan,
    starter: lockedSp,
    starterUsageType: lockedUsageType,
    relievers: nextRelievers,
  };
}

// ───────────────────────────── 실시간 중계 (감독 모드) 연동 ─────────────────────────────

/** 실시간 중계 화면에 넘기는 사용자 구단 경기의 경기 직전 상태 */
export interface PreparedLiveUserGame {
  input: RealisticGameSimInput;
  seed: number;
  ctx: {
    awayTeam: TeamId;
    homeTeam: TeamId;
    isPostseason: boolean;
    round: number;
    date: string;
    stadiumName: string;
    weather: RealisticGameSimInput['weather'];
    rivalryName?: string;
    awayStarterId: string;
    homeStarterId: string;
    awayLineupIds: string[];
    homeLineupIds: string[];
  };
}

type LiveGameHookState =
  | { mode: 'capture'; userTeam: TeamId; captured: PreparedLiveUserGame | null }
  | { mode: 'apply'; userTeam: TeamId; result: RealisticGameSimResult; applied: boolean };

let activeLiveGameHook: LiveGameHookState | null = null;
const LIVE_CAPTURE_SIGNAL = { liveCaptureSignal: true } as const;

/**
 * 다음 경기(정규시즌 1경기 또는 포스트시즌 1경기)의 사용자 구단 경기를 실시간 중계용으로 준비합니다.
 * - 원본 career는 변경하지 않습니다 (시뮬레이터 내부 복제본에서 경기 직전까지만 진행).
 * - 같은 career로 applyLiveUserGameResult를 호출하면 동일한 시드로 다시 진행되어, 중계 결과가 그대로 기록됩니다.
 * - 이번 라운드에 사용자 구단 경기가 없으면 null.
 */
export function prepareLiveUserGame(
  career: CareerSave,
  options?: { lockedPlan?: LockedGameLineupPlan }
): PreparedLiveUserGame | null {
  const hook: LiveGameHookState = { mode: 'capture', userTeam: career.playerTeamId, captured: null };
  activeLiveGameHook = hook;
  try {
    if (career.phase === 'POSTSEASON') simulateNextPostseasonGame(career, options);
    else simulateNextRegularGame(career, options);
  } catch (err) {
    if (err !== LIVE_CAPTURE_SIGNAL) throw err;
  } finally {
    activeLiveGameHook = null;
  }
  return hook.captured;
}

/**
 * 실시간 중계로 끝난 경기 결과를 반영해 다음 경기를 진행합니다.
 * (다른 구단 경기는 평소처럼 시뮬레이션되고, 사용자 구단 경기만 중계 결과로 대체)
 */
export function applyLiveUserGameResult(
  career: CareerSave,
  liveResult: RealisticGameSimResult,
  options?: { lockedPlan?: LockedGameLineupPlan }
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const hook: LiveGameHookState = {
    mode: 'apply',
    userTeam: career.playerTeamId,
    result: liveResult,
    applied: false,
  };
  activeLiveGameHook = hook;
  try {
    const out =
      career.phase === 'POSTSEASON'
        ? simulateNextPostseasonGame(career, options)
        : simulateNextRegularGame(career, options);
    if (!hook.applied) {
      throw new Error('실시간 중계 결과를 반영할 사용자 구단 경기를 찾지 못했습니다.');
    }
    return out;
  } finally {
    activeLiveGameHook = null;
  }
}

function simulateSingleGame(
  career: CareerSave,
  rng: SeededRng,
  params: {
    round: number;
    date: string;
    awayTeam: TeamId;
    homeTeam: TeamId;
    isPostseason: boolean;
    postseasonRound?: CareerSave['postseason']['currentRound'];
    isDoubleheader?: boolean;
    isDoubleheaderGame2?: boolean;
    lockedPlan?: LockedGameLineupPlan;
  }
): {
  game: GameRecord;
  newInjuries: InjuryLog[];
} {
  const {
    round,
    date,
    awayTeam,
    homeTeam,
    isPostseason,
    postseasonRound,
    isDoubleheader = false,
    isDoubleheaderGame2 = false,
    lockedPlan,
  } = params;
  ensureSeasonPlayerArcsInPlace(career);
  const useLocked =
    Boolean(lockedPlan) &&
    (lockedPlan!.season === undefined || lockedPlan!.season === career.season) &&
    lockedPlan!.round === round &&
    lockedPlan!.awayTeam === awayTeam &&
    lockedPlan!.homeTeam === homeTeam &&
    lockedPlan!.isPostseason === isPostseason;

  const prevAwayNextStarterIdx = career.teams[awayTeam]?.nextStarterIdx ?? 0;
  const prevHomeNextStarterIdx = career.teams[homeTeam]?.nextStarterIdx ?? 0;

  let awayPitchPlan = getTeamPitchingPlan(
    career,
    awayTeam,
    round,
    date,
    isPostseason,
    isDoubleheaderGame2
  );
  let homePitchPlan = getTeamPitchingPlan(
    career,
    homeTeam,
    round,
    date,
    isPostseason,
    isDoubleheaderGame2
  );
  if (useLocked && lockedPlan) {
    awayPitchPlan = applyLockedStarterOverride(
      career,
      awayTeam,
      awayPitchPlan,
      lockedPlan.awayStarterId,
      lockedPlan.awayStarterUsageType,
      date,
      round,
      prevAwayNextStarterIdx,
      isPostseason
    );
    homePitchPlan = applyLockedStarterOverride(
      career,
      homeTeam,
      homePitchPlan,
      lockedPlan.homeStarterId,
      lockedPlan.homeStarterUsageType,
      date,
      round,
      prevHomeNextStarterIdx,
      isPostseason
    );
  }
  const onNtDutyForGame = (p: Player) =>
    !isPostseason && isPlayerOnNationalTeamDuty(p, career.gamesPlayed);
  const awayLockedBatPlan =
    useLocked && lockedPlan
      ? buildBatterPlanFromLockedSlots(career, awayTeam, lockedPlan.awayLineup, isPostseason, onNtDutyForGame)
      : null;
  const homeLockedBatPlan =
    useLocked && lockedPlan
      ? buildBatterPlanFromLockedSlots(career, homeTeam, lockedPlan.homeLineup, isPostseason, onNtDutyForGame)
      : null;

  const awayBatPlan =
    awayLockedBatPlan ??
    buildRealisticGameLineupAndBench(
      career,
      awayTeam,
      homeTeam,
      homePitchPlan.starter,
      round,
      {
        isPostseason,
        isDoubleheaderGame2,
        ownStarter: awayPitchPlan.starter,
        isOnNationalDuty: onNtDutyForGame,
        getPerfDelta: (p) =>
          computePlayerGameDayPerformanceDelta(
            career,
            p,
            homeTeam,
            homePitchPlan.starter,
            false,
            round
          ),
        rng,
      }
    );
  const homeBatPlan =
    homeLockedBatPlan ??
    buildRealisticGameLineupAndBench(
      career,
      homeTeam,
      awayTeam,
      awayPitchPlan.starter,
      round,
      {
        isPostseason,
        isDoubleheaderGame2,
        ownStarter: homePitchPlan.starter,
        isOnNationalDuty: onNtDutyForGame,
        getPerfDelta: (p) =>
          computePlayerGameDayPerformanceDelta(
            career,
            p,
            awayTeam,
            awayPitchPlan.starter,
            true,
            round
          ),
        rng,
      }
    );
  for (const [teamId, plan, starter] of [
    [awayTeam, awayBatPlan, awayPitchPlan.starter],
    [homeTeam, homeBatPlan, homePitchPlan.starter],
  ] as const) {
    if (teamId === career.playerTeamId) {
      plan.manualBench = getManualTwoWayBench(career, teamId, plan, starter.id, isPostseason, onNtDutyForGame);
    }
  }
  const awayLineup = awayBatPlan.starters.map((s) => s.player);
  const homeLineup = homeBatPlan.starters.map((s) => s.player);

  const homeTeamInfo = KBO_TEAMS[homeTeam];
  const effectiveHomeStadium = getEffectiveTeamStadium(career, homeTeam);
  const homeStadiumEntity = career.stadiumSystem
    ? getTeamStadium(career, homeTeam)
    : null;
  const homeStadiumParkFactors = career.stadiumSystem
    ? getTeamStadiumParkFactors(career, homeTeam)
    : undefined;
  const parkFactor = effectiveHomeStadium.parkFactor ?? homeTeamInfo.parkFactor ?? 1.0;
  const rawWeather = generateGameWeather(homeTeam, date, rng);
  const weather = effectiveHomeStadium.isDome
    ? {
        condition: '돔구장' as const,
        tempC: 22,
        windDir: '무풍' as const,
        windKmh: 0,
        hrMult: 1.0,
        xbhMult: 1.0,
        pitchControlDelta: 0.4,
        summary: `${effectiveHomeStadium.stadiumName} · 22°C · 실내 무풍 (기상 변수 없음)`,
      }
    : rawWeather;
  const leagueEnv = career.leagueEnv;

  const awayCoach = getTeamCoachingProfile(career, awayTeam);
  const homeCoach = getTeamCoachingProfile(career, homeTeam);

  // #3: Captain & leadership clubhouse chemistry bonus
  const awayLeadBonus = ((career.teams[awayTeam].leadership?.veteranLeadership ?? 72) - 72) * 0.04;
  const homeLeadBonus = ((career.teams[homeTeam].leadership?.veteranLeadership ?? 72) - 72) * 0.04;

  // #2 & #24: Actual pitch repertoire (velocity, command, breaking pitches) vs batter platoon/breaking profile & hidden traits
  const rivalryProfile = getRivalryEffectProfile(career, awayTeam, homeTeam);
  const isHighStakesGame = isPostseason || Boolean(rivalryProfile);
  const awayPitVsHomeBat = computePitcherBatterMatchupEdge(awayPitchPlan.starter, homeLineup, isHighStakesGame);
  const homePitVsAwayBat = computePitcherBatterMatchupEdge(homePitchPlan.starter, awayLineup, isHighStakesGame);

  const calcLineupBatPower = (
    lineup: Player[],
    isHomeSide: boolean,
    oppTeamId: TeamId,
    oppStarter: Player
  ): number =>
    lineup.reduce((s, p) => {
      const focusBonus = isBattingFocus(p.trainingFocus) ? 1.2 : 0;
      const fatiguePenalty = Math.max(0, p.fatigue - 50) * 0.08 + (p.overuse?.riskLevel === '위험' ? 2.2 : p.overuse?.riskLevel === '주의' ? 0.8 : 0);
      const adaptPenalty = p.category !== '국내' && (p.kboAdaptation ?? 90) < 80 ? (80 - (p.kboAdaptation ?? 80)) * 0.14 : 0;
      const traitEdge = p.hiddenTrait === '꾸준함' ? 0.6 : isPostseason && p.hiddenTrait === '큰경기강세' ? 2.4 : 0;
      const rivalrySpirit = rivalryProfile
        ? computePlayerRivalrySpiritBonus(career, p, rivalryProfile, isHomeSide)
        : 0;
      const situationalDelta = computePlayerGameDayPerformanceDelta(
        career,
        p,
        oppTeamId,
        oppStarter,
        isHomeSide,
        round
      );
      const v18Bonus = getV18EngineSkillBonus(p);
      return (
        s +
        p.ability +
        v18Bonus +
        p.form * 1.1 +
        situationalDelta * 0.42 +
        focusBonus +
        traitEdge +
        rivalrySpirit -
        fatiguePenalty -
        adaptPenalty
      );
    }, 0) / Math.max(1, lineup.length);

  const calcDefenseSuppression = (lineup: Player[]): number =>
    lineup.filter((p) => p.trainingFocus === '수비').length * 0.35;

  const calcPitchPower = (
    plan: { starter: Player; relievers: Player[] },
    isHomeSide: boolean,
    oppTeamId: TeamId
  ): number => {
    const bullpenTop = plan.relievers.slice(0, 3);
    const bullpenAvg =
      bullpenTop.length > 0
        ? bullpenTop.reduce(
            (s, r) =>
              s +
              r.ability +
              r.form * 0.7 +
              computePlayerGameDayPerformanceDelta(career, r, oppTeamId, undefined, isHomeSide, round) * 0.35 +
              (rivalryProfile ? computePlayerRivalrySpiritBonus(career, r, rivalryProfile, isHomeSide) * 0.85 : 0) -
              r.fatigue * 0.14 -
              (r.overuse?.riskLevel === '위험' ? 2.8 : r.overuse?.riskLevel === '주의' ? 1.1 : 0),
            0
          ) / bullpenTop.length
        : 73;
    const starterFatiguePenalty =
      plan.starter.fatigue * 0.14 + Math.max(0, plan.starter.fatigue - 45) * 0.12;
    const starterFocusBonus =
      isStuffFocus(plan.starter.trainingFocus) || plan.starter.trainingFocus === '제구' ? 1.1 : 0;
    const starterRivalrySpirit = rivalryProfile
      ? computePlayerRivalrySpiritBonus(career, plan.starter, rivalryProfile, isHomeSide)
      : 0;
    const starterSituational = computePlayerGameDayPerformanceDelta(
      career,
      plan.starter,
      oppTeamId,
      undefined,
      isHomeSide,
      round
    );
    const adaptPenalty =
      plan.starter.category !== '국내' && (plan.starter.kboAdaptation ?? 90) < 80
        ? (80 - (plan.starter.kboAdaptation ?? 80)) * 0.15
        : 0;
    return (
      (plan.starter.ability +
        plan.starter.form * 1.05 +
        starterSituational * 0.45 +
        starterFocusBonus +
        starterRivalrySpirit -
        starterFatiguePenalty -
        adaptPenalty) *
        0.64 +
      bullpenAvg * 0.36
    );
  };

  const awayBatPower =
    calcLineupBatPower(awayLineup, false, homeTeam, homePitchPlan.starter) +
    awayCoach.battingEdge +
    awayLeadBonus -
    calcDefenseSuppression(homeLineup);
  const homeBatPower =
    calcLineupBatPower(homeLineup, true, awayTeam, awayPitchPlan.starter) +
    homeCoach.battingEdge +
    homeLeadBonus -
    calcDefenseSuppression(awayLineup) +
    1.15; // 홈 구장 이점

  const awayPitchPower =
    calcPitchPower(awayPitchPlan, false, homeTeam) +
    awayCoach.pitchingEdge +
    awayPitVsHomeBat.pitcherEdge * 0.55 +
    weather.pitchControlDelta * 0.4;
  const homePitchPower =
    calcPitchPower(homePitchPlan, true, awayTeam) +
    homeCoach.pitchingEdge +
    homePitVsAwayBat.pitcherEdge * 0.55 +
    weather.pitchControlDelta * 0.4;

  // 실제 야구 규칙 기반 타석(PA) 단위 이닝 시뮬레이션 엔진 (3아웃 종료 · 주자 초기화 · 선발/불펜/대타/대수비 교체 · 개인/팀 기록 100% 일치)
  const ruleMods = getActiveKboRuleModifiers(career);
  const envRunMult = (leagueEnv?.runMultiplier ?? 1.0) * (0.96 + weather.hrMult * 0.04);

  const simInput: RealisticGameSimInput = {
    career,
    awayTeam,
    homeTeam,
    awayBatPlan,
    homeBatPlan,
    awayPitchPlan,
    homePitchPlan,
    awayCoachEdge: {
      battingEdge: awayCoach.battingEdge + awayLeadBonus,
      pitchingEdge: awayCoach.pitchingEdge + awayPitVsHomeBat.pitcherEdge * 0.45,
      sendHomeAdj: awayCoach.sendHomeAdj,
      situationalRunAdj: awayCoach.situationalRunAdj,
      stealAdj: awayCoach.stealAdj,
      firstToThirdAdj: awayCoach.firstToThirdAdj,
    },
    homeCoachEdge: {
      battingEdge: homeCoach.battingEdge + homeLeadBonus,
      pitchingEdge: homeCoach.pitchingEdge + homePitVsAwayBat.pitcherEdge * 0.45,
      sendHomeAdj: homeCoach.sendHomeAdj,
      situationalRunAdj: homeCoach.situationalRunAdj,
      stealAdj: homeCoach.stealAdj,
      firstToThirdAdj: homeCoach.firstToThirdAdj,
    },
    parkFactor,
    stadiumParkFactors: homeStadiumParkFactors,
    weather,
    isDome: effectiveHomeStadium.isDome,
    envRunMult,
    envHrMult: leagueEnv?.hrMultiplier ?? 1.0,
    ruleMods: {
      runEnvMultiplier: ruleMods.runEnvMultiplier,
      extraInningCap: ruleMods.extraInningCap,
      hasTiebreaker: ruleMods.hasTiebreaker,
    },
    round,
    isPostseason,
    // 리그 전력 평준화: 정규시즌 승률 독주·추락 연쇄 가속 완화 (리그 합계 0 · 포스트시즌 미적용)
    parityShift: isPostseason
      ? undefined
      : { away: computeLeagueParityShift(career, awayTeam), home: computeLeagueParityShift(career, homeTeam) },
    getPerfDelta: (p, oppTid, isHomeSide, oppPit) => {
      const baseDelta = computePlayerGameDayPerformanceDelta(
        career,
        p,
        oppTid,
        oppPit,
        isHomeSide,
        round
      );
      const rivalryBonus = rivalryProfile
        ? computePlayerRivalrySpiritBonus(career, p, rivalryProfile, isHomeSide)
        : 0;
      const traitEdge =
        p.hiddenTrait === '꾸준함'
          ? 0.6
          : isPostseason && p.hiddenTrait === '큰경기강세'
          ? 2.2
          : 0;
      return baseDelta + rivalryBonus + traitEdge;
    },
    rng,
  };

  // 실시간 중계(감독 모드): 사용자 구단 경기는 경기 직전 상태를 넘기거나, 중계로 끝난 결과를 그대로 반영
  const liveHook = activeLiveGameHook;
  const isLiveTarget = Boolean(liveHook) && (awayTeam === liveHook!.userTeam || homeTeam === liveHook!.userTeam);
  if (liveHook && isLiveTarget && liveHook.mode === 'capture') {
    liveHook.captured = {
      input: simInput,
      seed: Math.floor(rng.next() * 0xffffffff) >>> 0,
      ctx: {
        awayTeam,
        homeTeam,
        isPostseason,
        round,
        date,
        stadiumName: effectiveHomeStadium.stadiumName,
        weather,
        rivalryName: rivalryProfile?.rivalry.name,
        awayStarterId: awayPitchPlan.starter.id,
        homeStarterId: homePitchPlan.starter.id,
        awayLineupIds: awayBatPlan.starters.map((s) => s.player.id),
        homeLineupIds: homeBatPlan.starters.map((s) => s.player.id),
      },
    };
    throw LIVE_CAPTURE_SIGNAL;
  }
  let gamePlay: RealisticGameSimResult;
  if (liveHook && isLiveTarget && liveHook.mode === 'apply' && !liveHook.applied) {
    liveHook.applied = true;
    gamePlay = liveHook.result;
  } else {
    gamePlay = simulateRealisticBaseballGame(simInput);
  }

  const awayInnings = gamePlay.awayInnings;
  const homeInnings = gamePlay.homeInnings;
  const awayRuns = gamePlay.awayRuns;
  const homeRuns = gamePlay.homeRuns;
  const isDraw = awayRuns === homeRuns;
  const winner: TeamId | '무승부' = isDraw ? '무승부' : awayRuns > homeRuns ? awayTeam : homeTeam;
  const loser: TeamId | '무승부' = isDraw ? '무승부' : awayRuns > homeRuns ? homeTeam : awayTeam;
  const awayTotalInnings = awayInnings.length;

  const awayBatBox = {
    lines: gamePlay.awayBatters,
    totalHits: gamePlay.awayHits,
    inGameInjuredBatterIds: gamePlay.awayInGameInjuredIds,
    subNotes: gamePlay.substitutionNotes.filter((_, i) => i < 4),
  };
  const homeBatBox = {
    lines: gamePlay.homeBatters,
    totalHits: gamePlay.homeHits,
    inGameInjuredBatterIds: gamePlay.homeInGameInjuredIds,
    subNotes: gamePlay.substitutionNotes.filter((_, i) => i >= 4),
  };
  const awayErrors = gamePlay.awayErrors;
  const homeErrors = gamePlay.homeErrors;
  const awayPitchLines = gamePlay.awayPitchers;
  const homePitchLines = gamePlay.homePitchers;
  if (gamePlay.isWalkOff) {
    homeBatBox.subNotes.unshift(`9회말+ 끝내기 승리 (${homeTeam} ${homeRuns}:${awayRuns} ${awayTeam})`);
  }
  if (gamePlay.isCalledGame && gamePlay.calledGameInning) {
    const calledBottomSkipped = homeInnings[homeInnings.length - 1] === null;
    const halfLabel = calledBottomSkipped ? `${gamePlay.calledGameInning}회초 종료` : `${gamePlay.calledGameInning}회말 종료`;
    const resultText = isDraw
      ? `무승부 (${awayTeam} ${awayRuns}:${homeRuns} ${homeTeam})`
      : `${winner} 강우콜드 승 (${awayTeam} ${awayRuns}:${homeRuns} ${homeTeam})`;
    homeBatBox.subNotes.unshift(
      `[${gamePlay.calledGameReason ?? '강우콜드'}게임] ${halfLabel} 후 폭우로 경기 중단 · ${resultText}`
    );
  }

  // Accumulate stats into career players (투타겸업 선수는 주 역할 stats와 보조 역할 twoWayAltStats에 양면 동시 누적!)
  const accumulateBatter = (line: BoxscoreBatterLine) => {
    const p = career.players[line.playerId];
    if (!p) return;
    const useAltForBat = Boolean(p.isTwoWay && p.role === '투수');
    let target: BatterStats;
    if (useAltForBat) {
      if (isPostseason) {
        if (!p.twoWayAltPostseasonStats || !('AB' in p.twoWayAltPostseasonStats)) {
          p.twoWayAltPostseasonStats = emptyBatterStats(false);
        }
        target = p.twoWayAltPostseasonStats as BatterStats;
      } else {
        if (!p.twoWayAltStats || !('AB' in p.twoWayAltStats)) {
          p.twoWayAltStats = emptyBatterStats(false);
        }
        target = p.twoWayAltStats as BatterStats;
      }
    } else {
      // 투타겸업이 아닌 투수가 타석에 선 경우(지명타자 해제 등): 시즌 투수 기록을 타자 기록으로 갈아끼우지 않음
      // (예전에는 여기서 투수 기록이 지워져 세이브·이닝 등이 0부터 다시 쌓였음). 타격 줄은 박스스코어에만 남김.
      const curBatTarget = isPostseason ? p.postseasonStats : p.stats;
      if (curBatTarget && 'outs' in curBatTarget) return;
      if (isPostseason && (!p.postseasonStats || !('AB' in p.postseasonStats))) {
        p.postseasonStats = emptyBatterStats(false);
      }
      if (!isPostseason && (!p.stats || !('AB' in p.stats))) {
        p.stats = emptyBatterStats(false);
      }
      target = isPostseason
        ? (p.postseasonStats as BatterStats)
        : (p.stats as BatterStats);
    }

    if (target.isPartial && target.PA === null) {
      // Preserve partial historical marker; accumulate confirmed HR/RBI & post-R9 detailed counters cleanly
      target.confirmedMinHR = (target.confirmedMinHR ?? 0) + line.HR;
      target.confirmedMinRBI = (target.confirmedMinRBI ?? 0) + line.RBI;
      // Track complete detailed stats starting from R10 inside ktSeriesBatting or convert cleanly?
      // Rule v4.60.27: Never fabricate 0s for missing G1-3, keep partialNote while accumulating exact post-R9 in a readable way:
      if (!p.ktSeriesBatting) p.ktSeriesBatting = emptyBatterStats(false);
      p.ktSeriesBatting.G = (p.ktSeriesBatting.G ?? 0) + 1;
      p.ktSeriesBatting.PA = (p.ktSeriesBatting.PA ?? 0) + line.PA;
      p.ktSeriesBatting.AB = (p.ktSeriesBatting.AB ?? 0) + line.AB;
      p.ktSeriesBatting.H = (p.ktSeriesBatting.H ?? 0) + line.H;
      p.ktSeriesBatting.B2 = (p.ktSeriesBatting.B2 ?? 0) + line.B2;
      p.ktSeriesBatting.B3 = (p.ktSeriesBatting.B3 ?? 0) + line.B3;
      p.ktSeriesBatting.HR = (p.ktSeriesBatting.HR ?? 0) + line.HR;
      p.ktSeriesBatting.BB = (p.ktSeriesBatting.BB ?? 0) + line.BB;
      p.ktSeriesBatting.HBP = (p.ktSeriesBatting.HBP ?? 0) + line.HBP;
      p.ktSeriesBatting.SF = (p.ktSeriesBatting.SF ?? 0) + line.SF;
      p.ktSeriesBatting.SO = (p.ktSeriesBatting.SO ?? 0) + line.SO;
      p.ktSeriesBatting.R = (p.ktSeriesBatting.R ?? 0) + line.R;
      p.ktSeriesBatting.RBI = (p.ktSeriesBatting.RBI ?? 0) + line.RBI;
      p.ktSeriesBatting.SB = (p.ktSeriesBatting.SB ?? 0) + line.SB;
      p.ktSeriesBatting.TB = (p.ktSeriesBatting.TB ?? 0) + line.TB;
    } else {
      target.G = (target.G ?? 0) + 1;
      target.PA = (target.PA ?? 0) + line.PA;
      target.AB = (target.AB ?? 0) + line.AB;
      target.H = (target.H ?? 0) + line.H;
      target.B2 = (target.B2 ?? 0) + line.B2;
      target.B3 = (target.B3 ?? 0) + line.B3;
      target.HR = (target.HR ?? 0) + line.HR;
      target.BB = (target.BB ?? 0) + line.BB;
      target.HBP = (target.HBP ?? 0) + line.HBP;
      target.SF = (target.SF ?? 0) + line.SF;
      target.SO = (target.SO ?? 0) + line.SO;
      target.R = (target.R ?? 0) + line.R;
      target.RBI = (target.RBI ?? 0) + line.RBI;
      target.SB = (target.SB ?? 0) + line.SB;
      target.TB = (target.TB ?? 0) + line.TB;
    }

    // Update short-term form (-5..+5, max +-2 per game)
    const gamePerf = line.H * 1 + line.HR * 2 + line.BB * 0.5 - (line.AB - line.H) * 0.25;
    const formDelta = gamePerf >= 2.2 ? 1 : gamePerf <= -0.8 ? -1 : 0;
    p.form = Math.max(-5, Math.min(5, p.form + formDelta));
  };

  const accumulatePitcher = (line: BoxscorePitcherLine) => {
    const p = career.players[line.playerId];
    if (!p) return;
    const useAltForPitch = Boolean(p.isTwoWay && p.role === '타자');
    let target: PitcherStats;
    if (useAltForPitch) {
      if (isPostseason) {
        if (!p.twoWayAltPostseasonStats || !('outs' in p.twoWayAltPostseasonStats)) {
          p.twoWayAltPostseasonStats = emptyPitcherStats(false);
        }
        target = p.twoWayAltPostseasonStats as PitcherStats;
      } else {
        if (!p.twoWayAltStats || !('outs' in p.twoWayAltStats)) {
          p.twoWayAltStats = emptyPitcherStats(false);
        }
        target = p.twoWayAltStats as PitcherStats;
      }
    } else {
      // 투타겸업이 아닌 타자가 등판한 경우: 시즌 타자 기록을 투수 기록으로 갈아끼우지 않음 (투구 줄은 박스스코어에만 남김)
      const curPitTarget = isPostseason ? p.postseasonStats : p.stats;
      if (curPitTarget && 'AB' in curPitTarget) return;
      if (isPostseason && (!p.postseasonStats || !('outs' in p.postseasonStats))) {
        p.postseasonStats = emptyPitcherStats(false);
      }
      if (!isPostseason && (!p.stats || !('outs' in p.stats))) {
        p.stats = emptyPitcherStats(false);
      }
      target = isPostseason
        ? (p.postseasonStats as PitcherStats)
        : (p.stats as PitcherStats);
    }

    target.G = (target.G ?? 0) + 1;
    target.GS = (target.GS ?? 0) + line.GS;
    target.outs = (target.outs ?? 0) + line.outs;
    target.W = (target.W ?? 0) + line.W;
    target.L = (target.L ?? 0) + line.L;
    target.HLD = (target.HLD ?? 0) + line.HLD;
    target.SV = (target.SV ?? 0) + line.SV;
    if (line.BS) target.BS = (target.BS ?? 0) + line.BS;
    if (line.QS) target.QS = (target.QS ?? 0) + line.QS;
    if (line.QSP) target.QSP = (target.QSP ?? 0) + line.QSP;
    if (line.CG) target.CG = (target.CG ?? 0) + line.CG;
    if (line.SHO) target.SHO = (target.SHO ?? 0) + line.SHO;
    if (line.NH) target.NH = (target.NH ?? 0) + line.NH;
    if (line.PG) target.PG = (target.PG ?? 0) + line.PG;
    if (target.H !== null) target.H += line.H;
    else if (!target.isPartial) target.H = line.H;
    if (target.BB !== null) target.BB += line.BB;
    else if (!target.isPartial) target.BB = line.BB;
    if (target.SO !== null) target.SO += line.SO;
    else if (!target.isPartial) target.SO = line.SO;
    if (target.ER !== null) target.ER += line.ER;
    else if (!target.isPartial) target.ER = line.ER;
    if (target.R !== null) target.R += line.R;
    else if (!target.isPartial) target.R = line.R;
    if (target.HR !== null) target.HR += line.HR;
    else if (!target.isPartial) target.HR = line.HR;
    if (target.PC !== null) target.PC += line.PC;
    else if (!target.isPartial) target.PC = line.PC;

    const pPerf = line.outs * 0.25 - line.ER * 1.1 + line.SO * 0.3;
    const fDelta = pPerf >= 2.2 ? 1 : pPerf <= -1.2 ? -1 : 0;
    p.form = Math.max(-5, Math.min(5, p.form + fDelta));
  };

  if (!isPostseason) {
    accumulateTeamSeasonStatsInPlace(career, [
      { teamId: awayTeam, batters: awayBatBox.lines, pitchers: awayPitchLines },
      { teamId: homeTeam, batters: homeBatBox.lines, pitchers: homePitchLines },
    ]);
  }
  awayBatBox.lines.forEach(accumulateBatter);
  homeBatBox.lines.forEach(accumulateBatter);
  awayPitchLines.forEach(accumulatePitcher);
  homePitchLines.forEach(accumulatePitcher);

  // 경기 출전 포지션별 반복 출전 수비 숙련도 성장 반영 (주/보조/신규 포지션 출전 모두 추적)
  for (const line of [...awayBatBox.lines, ...homeBatBox.lines]) {
    const bp = career.players[line.playerId];
    if (bp && (bp.role === '타자' || bp.isTwoWay) && line.position) {
      recordPositionAppearanceAndGrowProficiencyInPlace(bp, line.position as Player['position'], !line.isSubstitute);
    }
  }

  // Update batter fatigue, bench idle streaks & playing-time morale/dissatisfaction for both clubs
  updateBatterWorkloadAndMoraleAfterGameInPlace(career, awayTeam, date, round, awayBatBox.lines, {
    isDoubleheaderGame2,
  });
  updateBatterWorkloadAndMoraleAfterGameInPlace(career, homeTeam, date, round, homeBatBox.lines, {
    isDoubleheaderGame2,
  });

  // Update pitcher fatigue, consecutive days, recent 3-day pitches, lastPitchedDate & rest recovery for non-pitching arms
  const awayBullpenFatigueMult = career.stadiumSystem
    ? getStadiumFacilityEffects(career, awayTeam).bullpenFatigueMult
    : 1.0;
  const homeBullpenFatigueMult = career.stadiumSystem
    ? getStadiumFacilityEffects(career, homeTeam).bullpenFatigueMult
    : 1.0;
  updatePitcherWorkloadAfterGameInPlace(career, awayTeam, date, round, awayPitchLines, {
    isDoubleheaderGame2,
    bullpenFatigueMult: awayBullpenFatigueMult,
  });
  updatePitcherWorkloadAfterGameInPlace(career, homeTeam, date, round, homePitchLines, {
    isDoubleheaderGame2,
    bullpenFatigueMult: homeBullpenFatigueMult,
  });

  // Injury checks (v4.56 + pitcher연투/누적피로 + mid-game batter injury replacement) for participants
  const newInjuries: InjuryLog[] = [];
  const inGameInjuredBatterSet = new Set<string>([
    ...awayBatBox.inGameInjuredBatterIds,
    ...homeBatBox.inGameInjuredBatterIds,
  ]);
  for (const injPid of inGameInjuredBatterSet) {
    if (career.editorNoInjuries) break;
    const p = career.players[injPid];
    if (!p || p.injury) continue;
    const sevRoll = rng.next();
    const severity: InjurySeverity = sevRoll < 0.72 ? '경미' : sevRoll < 0.94 ? '보통' : '장기';
    const injId = `inj-ig-r${round}-${p.id}`;
    const kind = pickInjuryKind('타자', severity, hashSeasonDiversity(`${career.season}-${injId}`));
    const days = rng.int(kind.minDays, kind.maxDays);
    const desc = kind.description;
    p.injury = {
      id: injId,
      playerId: p.id,
      playerName: p.name,
      teamId: p.teamId,
      description: desc,
      bodyPart: kind.bodyPart,
      severity,
      daysTotal: days,
      daysRemaining: days,
      occurredRound: round,
      occurredDate: date,
    };
    p.injuryHistoryCount = (p.injuryHistoryCount ?? 0) + 1;
    p.rehabGamesLeft = severity === '장기' ? 6 : severity === '보통' ? 3 : 0;
    p.gameDayActive = false;
    hydrateInjuryRehabStateInPlace(career, p);
    if (p.teamId === career.playerTeamId && p.ability >= 76 && days >= 14) {
      queueMediaInterviewInPlace(career, 'KEY_PLAYER_INJURY', {
        playerName: p.name,
        injuryDesc: desc,
        daysOut: days,
      });
    }
    newInjuries.push({
      id: injId,
      date,
      round,
      teamId: p.teamId,
      playerId: p.id,
      playerName: p.name,
      severity,
      days,
      description: desc,
    });
  }

  const participantMap = new Map<string, Player>();
  for (const pl of [
    ...awayBatBox.lines.map((l) => career.players[l.playerId]),
    ...homeBatBox.lines.map((l) => career.players[l.playerId]),
    ...awayPitchLines.map((l) => career.players[l.playerId]),
    ...homePitchLines.map((l) => career.players[l.playerId]),
  ]) {
    if (pl && !participantMap.has(pl.id)) {
      participantMap.set(pl.id, pl);
    }
  }
  const participants = Array.from(participantMap.values());

  for (const p of participants) {
    if (p.injury) continue;
    p.consecutiveAppearances = (p.consecutiveAppearances ?? 0) + 1;
    if (career.editorNoInjuries) continue;
    const consecRisk = p.consecutiveAppearances >= 5 ? 0.0022 : 0;
    const pitcherConsecRisk =
      p.role === '투수'
        ? (p.consecutivePitchDays ?? 0) >= 3
          ? 0.0055
          : (p.consecutivePitchDays ?? 0) === 2
          ? 0.0018
          : 0
        : 0;
    const pitcherLoadRisk =
      p.role === '투수' && (p.recent3DayPitches ?? 0) >= 115 ? 0.0028 : 0;
    const rawProb =
      0.003 +
      (p.age >= 33 ? 0.0022 : 0) +
      (p.fatigue > 62 ? 0.0045 : 0) +
      consecRisk +
      pitcherConsecRisk +
      pitcherLoadRisk;
    const stadiumInjuryMult = career.stadiumSystem
      ? getStadiumFacilityEffects(career, p.teamId).injuryRiskMult
      : 1.0;
    const clubFac = getEffectiveClubFacilityLevels(career, p.teamId);
    const medicalFactor = Math.max(0.70, 1 - (clubFac.medicalLevel - 1) * 0.065);
    const trainerEffect = getTrainingCoachEffect(career, p.teamId);
    const baseProb = rawProb * medicalFactor * stadiumInjuryMult * trainerEffect.injuryRiskMult;
    if (rng.next() < baseProb) {
      const sevRoll = rng.next();
      const severity: InjurySeverity = sevRoll < 0.68 ? '경미' : sevRoll < 0.93 ? '보통' : '장기';
      const injId = `inj-r${round}-${p.id}`;
      const kind = pickInjuryKind(
        p.role === '투수' ? '투수' : '타자',
        severity,
        hashSeasonDiversity(`${career.season}-${injId}`)
      );
      const rawDays = rng.int(kind.minDays, kind.maxDays);
      const days = Math.max(1, Math.round(rawDays * trainerEffect.injuryDaysMult));
      const desc = kind.description;
      p.injury = {
        id: injId,
        playerId: p.id,
        playerName: p.name,
        teamId: p.teamId,
        description: desc,
        bodyPart: kind.bodyPart,
        severity,
        daysTotal: days,
        daysRemaining: days,
        occurredRound: round,
        occurredDate: date,
      };
      p.injuryHistoryCount = (p.injuryHistoryCount ?? 0) + 1;
      p.rehabGamesLeft = severity === '장기' ? 6 : severity === '보통' ? 3 : 0;
      p.gameDayActive = false;
      hydrateInjuryRehabStateInPlace(career, p);
      if (p.teamId === career.playerTeamId && p.ability >= 76 && days >= 14) {
        queueMediaInterviewInPlace(career, 'KEY_PLAYER_INJURY', {
          playerName: p.name,
          injuryDesc: desc,
          daysOut: days,
        });
      }

      newInjuries.push({
        id: injId,
        date,
        round,
        teamId: p.teamId,
        playerId: p.id,
        playerName: p.name,
        severity,
        days,
        description: desc,
      });
    }
  }

  // Pick 2-3 Key Performers with concrete numbers
  const keyPerformers: KeyPerformer[] = [];
  const allBatters = [...awayBatBox.lines, ...homeBatBox.lines].sort(
    (a, b) => b.HR * 4 + b.RBI * 2 + b.H - (a.HR * 4 + a.RBI * 2 + a.H)
  );
  const allPitchers = [...awayPitchLines, ...homePitchLines].sort(
    (a, b) => b.W * 6 + b.SV * 3 + b.outs * 0.4 - b.ER * 2 - (a.W * 6 + a.SV * 3 + a.outs * 0.4 - a.ER * 2)
  );

  if (allPitchers[0]) {
    const pt = allPitchers[0];
    const pObj = career.players[pt.playerId];
    keyPerformers.push({
      playerName: pt.name,
      teamId: pObj?.teamId ?? homeTeam,
      role: '투수',
      summary: `${formatIP(pt.outs)}이닝 ${pt.ER}자책 ${pt.SO}K${pt.W ? ' (승)' : pt.SV ? ' (세이브)' : ''}`,
    });
  }
  for (let i = 0; i < Math.min(2, allBatters.length); i++) {
    const bt = allBatters[i];
    const pObj = career.players[bt.playerId];
    keyPerformers.push({
      playerName: bt.name,
      teamId: pObj?.teamId ?? homeTeam,
      role: '타자',
      summary: `${bt.AB}타수 ${bt.H}안타${bt.HR > 0 ? ` ${bt.HR}홈런` : ''} ${bt.RBI}타점`,
    });
  }

  // Real in-game tactical substitutions (PH/PR/DEF/INJ) & lineup rotation logs + rivalry/rainout markers (#16, #22)
  const ohtaniNotes = [
    ...awayBatPlan.rotationNotes.filter((n) => n.includes('투타 겸업 출전:')),
    ...homeBatPlan.rotationNotes.filter((n) => n.includes('투타 겸업 출전:')),
  ];
  const subNotes: string[] = Array.from(
    new Set([...ohtaniNotes, ...awayBatBox.subNotes, ...homeBatBox.subNotes])
  ).slice(0, 8);
  const extraInnings = awayTotalInnings > 9 ? awayTotalInnings : undefined;
  const isRivalryGame = Boolean(rivalryProfile);
  if (rivalryProfile) {
    // Rivalry game physical/mental intensity: extra exertion + winning-side fighting spirit form surge
    for (const pl of participants) {
      const fatigueAdd = pl.role === '투수' ? rivalryProfile.extraFatigue : Math.max(1, Math.round(rivalryProfile.extraFatigue * 0.6));
      pl.fatigue = Math.min(100, pl.fatigue + fatigueAdd);
      if (!isDraw && pl.teamId === winner && rng.next() < rivalryProfile.winnerFormBoostProb) {
        pl.form = Math.min(5, pl.form + 1);
      }
    }
    subNotes.push(
      `[${rivalryProfile.rivalry.name} · 열기 ${rivalryProfile.rivalry.intensity}] 양 팀 투지 +${rivalryProfile.spiritPowerBonus.toFixed(1)} 발동 · 혈투 피로 +${rivalryProfile.extraFatigue}`
    );
  }
  const isDome = effectiveHomeStadium.isDome;
  const isCalledGame = gamePlay.isCalledGame;
  const calledGameInning = gamePlay.calledGameInning;
  const calledGameReason = gamePlay.calledGameReason;
  const isRainoutRescheduled =
    !isPostseason && !isDome && !isCalledGame && !isDoubleheaderGame2 && !isDoubleheader && rng.next() < 0.04;
  if (isRainoutRescheduled) {
    // Rainout gives both clubs extra bullpen/starter rest recovery before makeup
    for (const pl of participants) {
      pl.fatigue = Math.max(0, pl.fatigue - 10);
      if (pl.role === '투수') {
        pl.consecutivePitchDays = 0;
      }
    }
    subNotes.push('우천 순연 후 재편성 경기 (양 팀 투수진 휴식 회복 및 연투 리셋)');
  }

  // #19 & #26: Track player overuse (catcher consecutive starts, pitcher연투/105구+) & 1군 registration days
  updateOveruseAfterGame(
    career,
    awayTeam,
    new Set(awayBatBox.lines.filter((l) => !l.isSubstitute).map((l) => l.playerId)),
    awayPitchLines.map((pl) => ({ playerId: pl.playerId, isStarter: pl.GS > 0, pitchCount: pl.PC })),
    { isDoubleheaderGame2, date }
  );
  updateOveruseAfterGame(
    career,
    homeTeam,
    new Set(homeBatBox.lines.filter((l) => !l.isSubstitute).map((l) => l.playerId)),
    homePitchLines.map((pl) => ({ playerId: pl.playerId, isStarter: pl.GS > 0, pitchCount: pl.PC })),
    { isDoubleheaderGame2, date }
  );

  const game: GameRecord = {
    id: `sim-s${career.season}-${isPostseason ? 'ps' : 'reg'}-r${round}-${awayTeam}-${homeTeam}`,
    round,
    date,
    awayTeam,
    homeTeam,
    stadiumId: homeStadiumEntity?.stadiumId,
    stadiumName: effectiveHomeStadium.stadiumName,
    awayRuns,
    homeRuns,
    awayHits: awayBatBox.totalHits,
    homeHits: homeBatBox.totalHits,
    awayErrors,
    homeErrors,
    innings: {
      away: awayInnings,
      home: homeInnings,
    },
    winner,
    loser,
    isDraw,
    isPostseason,
    postseasonRound,
    source: isPostseason ? '게임 내 포스트시즌 가상 시뮬레이션' : '게임 내 정규시즌 가상 시뮬레이션',
    isSynthetic: true,
    keyPerformers,
    extraInnings,
    isCalledGame: isCalledGame || undefined,
    calledGameInning,
    calledGameReason,
    isRainoutRescheduled,
    substitutionNotes: subNotes.length > 0 ? subNotes : undefined,
    isRivalryGame,
    rivalryName: rivalryProfile?.rivalry.name,
    rivalryIntensity: rivalryProfile?.rivalry.intensity,
    rivalryEffectNote: rivalryProfile?.summaryText,
    weather,
    boxscore: {
      awayBatters: awayBatBox.lines,
      homeBatters: homeBatBox.lines,
      awayPitchers: awayPitchLines,
      homePitchers: homePitchLines,
    },
  };

  // Update dynamic rivalry H2H & heat (and forge new rivalries from postseason clashes)
  const rivalryUpdate = recordGameRivalryOutcome(career, game);
  if (rivalryUpdate.rivalry) {
    game.isRivalryGame = true;
    game.rivalryName = rivalryUpdate.rivalry.name;
    game.rivalryIntensity = rivalryUpdate.rivalry.intensity;
    if (!game.rivalryEffectNote) {
      game.rivalryEffectNote = `열기 ${rivalryUpdate.rivalry.intensity} · 포스트시즌 신흥 라이벌전`;
    }
    if (rivalryUpdate.newlyCreated) {
      if (!career.newsFeed) career.newsFeed = [];
      career.newsFeed.unshift({
        id: `news-new-rivalry-${round}-${rivalryUpdate.rivalry.id}`,
        date,
        season: career.season,
        category: '경기·시리즈',
        headline: `[신흥 라이벌 탄생] ${KBO_TEAMS[awayTeam].shortName}·${KBO_TEAMS[homeTeam].shortName}, 가을야구 맞대결로 [${rivalryUpdate.rivalry.name}] 형성`,
        body: `포스트시즌 혈투를 계기로 두 구단이 새로운 KBO 공식 라이벌 관계(열기 ${rivalryUpdate.rivalry.intensity})로 등록되었습니다. 향후 맞대결에서 선수단 투지와 관중 열기가 크게 상승합니다.`,
        teamId: homeTeam,
        isHighlight: true,
      });
    }
  }

  if (isCalledGame && calledGameInning && (awayTeam === career.playerTeamId || homeTeam === career.playerTeamId)) {
    if (!career.newsFeed) career.newsFeed = [];
    const calledScoreStr = `${KBO_TEAMS[awayTeam].shortName} ${awayRuns}:${homeRuns} ${KBO_TEAMS[homeTeam].shortName}`;
    career.newsFeed.unshift({
      id: `news-called-game-${career.season}-r${round}-${awayTeam}-${homeTeam}`,
      date,
      season: career.season,
      category: '경기·시리즈',
      headline: `[${calledGameInning}회 강우콜드] ${calledScoreStr} — 폭우 속 ${isDraw ? '강우콜드 무승부' : `${KBO_TEAMS[winner as TeamId].shortName} 콜드승`}`,
      body: `${effectiveHomeStadium.stadiumName}에서 열린 ${KBO_TEAMS[awayTeam].name}와 ${KBO_TEAMS[homeTeam].name}의 경기가 ${calledGameInning}회 정식경기 성립 이후 급격한 우천 악화로 ${calledGameReason ?? '강우콜드'}게임 선언되었습니다. (${calledScoreStr})`,
      teamId: homeTeam === career.playerTeamId ? homeTeam : awayTeam,
      isHighlight: true,
    });
  }

  const integrity = verifyGameBoxscoreIntegrity(game);
  game.verified = integrity.valid;
  game.validationNote = integrity.valid
    ? `박스스코어 자동 검증 완료 (${effectiveHomeStadium.stadiumName.split(' ')[0]} · 구장계수 ${parkFactor.toFixed(2)} · ${weather.condition} ${weather.tempC}°C${isCalledGame && calledGameInning ? ` · ${calledGameInning}회 ${calledGameReason ?? '강우콜드'}` : extraInnings ? ` · 연장 ${extraInnings}회` : ''})`
    : integrity.issues.join(' / ');

  return { game, newInjuries };
}

function diffIsoCalendarDaysLocal(fromIso?: string, toIso?: string): number | null {
  if (!fromIso || !toIso) return null;
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return null;
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

function advanceDailyRecoveryAndInjuries(
  career: CareerSave,
  skipTeamIds?: Set<TeamId>,
  options?: { playingTeamIds?: Set<TeamId>; dateStr?: string; isPostseasonDay?: boolean }
): void {
  const teamFacCache = new Map<TeamId, { medicalLevel: number; academyLevel: number; medCondMult: number; acadCondMult: number }>();
  const getTeamFac = (tid: TeamId) => {
    let cached = teamFacCache.get(tid);
    if (!cached) {
      cached = getEffectiveClubFacilityLevels(career, tid);
      teamFacCache.set(tid, cached);
    }
    return cached;
  };
  const trainerRecovery = new Map<TeamId, number>();
  const dateStr = options?.dateStr ?? career.currentDate;
  const formSeedKey = dateStr ? `${career.gamesPlayed}-${dateStr}` : String(career.gamesPlayed);
  const isPostseasonDay = Boolean(options?.isPostseasonDay || career.phase === 'POSTSEASON');
  const playingTeamIds = options?.playingTeamIds;
  for (const p of Object.values(career.players)) {
    if (skipTeamIds && skipTeamIds.has(p.teamId)) continue;
    const isRestingWaitingTeam = Boolean(isPostseasonDay && playingTeamIds && !playingTeamIds.has(p.teamId));
    // Recover pitcher/player fatigue each day (사용자·AI 구단 모두 구단 메디컬 시설 수준 반영)
    if (p.fatigue > 0) {
      const baseRec = p.role === '타자' ? (isRestingWaitingTeam ? 8 : 5) : p.pitchRole === '선발' ? 16 : 22;
      const fac = getTeamFac(p.teamId);
      const medicalBonus = Math.round((fac.medicalLevel - 1) * 1.8 * fac.medCondMult);
      const bonus = p.role === '타자' ? Math.round(medicalBonus * 0.4) : medicalBonus;
      let trainerBonus = trainerRecovery.get(p.teamId);
      if (trainerBonus === undefined) {
        trainerBonus = getTrainingCoachEffect(career, p.teamId).fatigueRecoveryBonus;
        trainerRecovery.set(p.teamId, trainerBonus);
      }
      // 체력 훈련: 피로 회복 소폭 가속
      const staminaTraining = p.trainingFocus === '체력' ? (p.role === '타자' ? 1 : 2) : 0;
      p.fatigue = Math.max(0, p.fatigue - (baseRec + bonus + trainerBonus + staminaTraining));
    }
    // 포스트시즌 상위 시드 대기 중(비경기 구단): 연투·3일/7일 투구량·혹사 피로 경고 자동 경감 및 해소
    if (isRestingWaitingTeam) {
      p.consecutiveAppearances = 0;
      if (p.role === '투수' || p.isTwoWay) {
        p.consecutivePitchDays = 0;
        if (Array.isArray(p.recentPitchLog) && p.recentPitchLog.length > 0 && dateStr) {
          let sum3 = 0;
          let sum7 = 0;
          for (const entry of p.recentPitchLog) {
            const d = diffIsoCalendarDaysLocal(entry.date, dateStr);
            if (d === null || d < 0) continue;
            if (d <= 2) sum3 += entry.pitches ?? 0;
            if (d <= 6) sum7 += entry.pitches ?? 0;
          }
          p.recent3DayPitches = sum3;
          if (p.overuse) {
            p.overuse.recent7dPitches = sum7;
          }
        } else {
          p.recent3DayPitches = Math.max(0, Math.round((p.recent3DayPitches ?? 0) * 0.5) - 10);
          if (p.overuse) {
            p.overuse.recent7dPitches = Math.max(0, Math.round((p.overuse.recent7dPitches ?? 0) * 0.72) - 8);
          }
        }
      }
      if (p.overuse) {
        p.overuse.consecutivePitchDays = 0;
        p.overuse.consecutiveStarts = 0;
        if (p.role === '타자' && !p.isTwoWay) {
          p.overuse.recent7dPitches = 0;
        }
        const r7 = p.overuse.recent7dPitches ?? 0;
        p.overuse.riskLevel =
          p.fatigue >= 65 || r7 >= 115
            ? '위험'
            : p.fatigue >= 46 || r7 >= 85
              ? '주의'
              : '정상';
      }
    }
    // 극단적 컨디션(-5 / +5) 고착 및 장기 우세 편향 방지: 매일 점진적 평균 회귀 (+ 포스트시즌 대기 중 날짜별 자연 컨디션 변동)
    if (p.form >= 3) {
      p.form -= 1;
    } else if (p.form <= -3) {
      p.form += 1;
    } else if (isRestingWaitingTeam) {
      const h = hashSeasonDiversity(`ps-rest-form-${formSeedKey}-${p.id}`);
      if (p.form < 0) {
        if (h % 2 === 0) p.form += 1;
      } else if (p.form === 0) {
        if (h % 5 === 0) p.form += h % 10 === 0 ? 1 : -1;
      } else if (h % 4 === 0) {
        p.form -= 1;
      }
    } else if (
      (p.form === 2 || p.form === -2) &&
      hashSeasonDiversity(`form-revert-${formSeedKey}-${p.id}`) % 3 === 0
    ) {
      p.form += p.form > 0 ? -1 : 1;
    } else if (
      (p.form === 1 || p.form === -1) &&
      hashSeasonDiversity(`form-revert1-${formSeedKey}-${p.id}`) % 4 === 0
    ) {
      p.form += p.form > 0 ? -1 : 1;
    }
    trackInjuryMissedGameInPlace(career, p);
    if (p.injury) {
      p.injury.daysRemaining = Math.max(0, p.injury.daysRemaining - 1);
      if (p.injury.daysRemaining <= 4 && (p.injury.rehabGamesTarget ?? 0) > 0) {
        p.injury.rehabGamesPlayed = Math.min(
          p.injury.rehabGamesTarget!,
          (p.injury.rehabGamesPlayed ?? 0) + 1
        );
      }
      hydrateInjuryRehabStateInPlace(career, p);
      if (p.injury.daysRemaining <= 0) {
        const completedSnap = { ...p.injury };
        // 사용자 구단의 21일+ 장기 부상은 며칠간 단장 승인을 기다리고, 승인이 없으면 일반 부상처럼 자동 완치·복귀 처리
        p.injury.activationWaitDays = (p.injury.activationWaitDays ?? 0) + 1;
        if (
          p.teamId === career.playerTeamId &&
          completedSnap.daysTotal >= 21 &&
          p.rosterTier === '2군' &&
          p.injury.activationWaitDays <= INJURY_ACTIVATION_WAIT_DAYS
        ) {
          p.injury.awaitingUserActivation = true;
          p.injury.rehabStage = 7;
          p.injury.rehabStageLabel = '7. 1군 복귀 가능';
          p.injury.medicalClearance = '완전회복';
        } else {
          archiveCompletedInjuryInPlace(career, p, completedSnap, { rushedReturn: false });
          // 부상 중 2군 말소된 사용자 구단 선수는 완치 후 1군 자동 복귀 대기로 표시
          markInjuryDemotedPlayerForRecallInPlace(career, p);
          p.injury = null;
          // 단순 경미 부상은 컨디션·능력치 과도 하락 방지
          if (completedSnap.severity !== '경미') {
            p.form = Math.max(-5, p.form - 2);
          }
          // 출장 정원(28) 유지하며 복귀 (정원이 차 있으면 같은 역할 비주전 1명과 교체)
          restoreHealedPlayerGameDayActiveInPlace(career, p.id);
        }
      }
    } else if (p.rosterTier === '1군') {
      if ((p.rehabGamesLeft ?? 0) > 0) {
        // 1군 복귀 선수도 경기일 경과에 따라 재활 실전 감각 페널티 자연 해소 (시즌 영구 디버프 고착 방지)
        p.rehabGamesLeft = Math.max(0, (p.rehabGamesLeft ?? 0) - 1);
      }
      if (p.postInjuryRust) {
        tickPostInjurySharpnessInPlace(p, 1);
      }
    }
  }
}

/**
 * v4.58 10-game interval performance + Korean age rating evaluation for all 10 teams.
 * Requires >= 30 PA (hitters) or >= 10 IP (30 outs, pitchers). Season cap +-8, ability <= potential.
 */
function runTenGameGrowthEvaluation(
  career: CareerSave,
  rng: SeededRng,
  teamGamesAfterRound: Map<TeamId, number>,
  round: number,
  date: string
): GrowthLog[] {
  const logs: GrowthLog[] = [];

  for (const teamId of getActiveTeamIds(career)) {
    const teamGames = teamGamesAfterRound.get(teamId) ?? 0;
    if (teamGames === 0 || teamGames % 10 !== 0) continue;

    // 신규 포지션 집중 훈련 숙련도 성장 처리 (10경기 주기)
    applyPositionTrainingProgressInPlace(career, teamId);
    // 구종 개발·포지션 전향·보직 전향 과제 진행 (전 구단 공통)
    advanceTeamDevelopmentInPlace(career, teamId, teamGames, date);

    const coachProf = getTeamCoachingProfile(career, teamId);
    const clubFac = getEffectiveClubFacilityLevels(career, teamId);
    const academyLevel = clubFac.academyLevel;
    const stadiumTrainMult = career.stadiumSystem
      ? getStadiumFacilityEffects(career, teamId).trainingEfficiencyMult
      : 1.0;
    const stadiumTrainContrib = Number(((stadiumTrainMult - 1.0) * 3.0).toFixed(2));
    const facilityContribution = Number(
      ((clubFac.academyLevel - 1) * 0.14 * clubFac.acadCondMult + stadiumTrainContrib).toFixed(2)
    );

    for (const p of Object.values(career.players)) {
      if (
        p.teamId !== teamId ||
        (p.rosterTier !== '1군' && p.rosterTier !== '2군' && p.rosterTier !== '육성') ||
        isMilitaryServing(p.militaryStatus) ||
        Boolean(p.overseasTrainingLocation)
      ) {
        continue;
      }
      if (p.lastEvaluatedAtTeamGames >= teamGames) continue;

      let qualifiedSample = false;
      let perfScore = 0;
      let sampleText = '';
      let playingTimeNote = '';
      let isFuturesOnly = false;
      const growthProtected = isRookieGrowthProtected(p, career.season);

      const isTwoWayPlayer = Boolean(p.isTwoWay);
      const isFuturesDevEligible =
        (p.rosterTier === '2군' || p.rosterTier === '육성') &&
        (p.age <= 26 || (p.growthCurveProfile === '대기만성' && p.age <= 28) || (isTwoWayPlayer && p.age <= 27)) &&
        p.potential - p.ability >= (isTwoWayPlayer ? 2 : 3) &&
        p.ability < (isTwoWayPlayer ? 74 : 72);

      // 10경기 주기 게이트(teamGames % 10 === 0)와 정합되도록 투타겸업 20경기 / 일반 30경기 주기 적용
      const futuresEvalInterval = isTwoWayPlayer ? 20 : 30;
      const evalBat1st = (b: BatterStats | undefined, minPa: number) => {
        if (!b) return null;
        const pa = b.PA ?? (p.role === '타자' ? p.ktSeriesBatting?.PA : 0) ?? 0;
        if (pa < minPa) return null;
        const src = b.PA !== null ? b : p.ktSeriesBatting!;
        const ops = calcOPS(src) ?? 0.72;
        const opsText = ops >= 1 ? ops.toFixed(3) : ops.toFixed(3).replace(/^0/, '');
        return {
          perf: (ops - 0.74) * 9.0,
          text: `${pa}타석 OPS ${opsText}`,
          note: pa >= 60 ? '1군 주전 출장' : '1군 실전 출장',
        };
      };
      const evalPit1st = (ps: PitcherStats | undefined, minOuts: number) => {
        if (!ps) return null;
        const outs = ps.outs ?? 0;
        if (outs < minOuts) return null;
        const era = calcERA(ps.ER, outs) ?? 4.2;
        const whip = calcWHIP(ps.H, ps.BB, outs) ?? 1.35;
        return {
          perf: getPitcherGrowthPerfScore(era, whip, outs),
          text: `${formatIP(outs)}이닝 ERA ${era.toFixed(2)}`,
          note: outs >= 60 ? '1군 주축 등판' : '1군 마운드 출장',
        };
      };

      if (isTwoWayPlayer) {
        const batSrc =
          p.role === '타자'
            ? (p.stats as BatterStats)
            : p.twoWayAltStats && 'AB' in p.twoWayAltStats
              ? (p.twoWayAltStats as BatterStats)
              : undefined;
        const pitSrc =
          p.role === '투수'
            ? (p.stats as PitcherStats)
            : p.twoWayAltStats && 'outs' in p.twoWayAltStats
              ? (p.twoWayAltStats as PitcherStats)
              : undefined;
        const batEval = evalBat1st(batSrc, 18);
        const pitEval = evalPit1st(pitSrc, 18);

        if (batEval && pitEval) {
          qualifiedSample = true;
          perfScore = Math.max(batEval.perf, pitEval.perf) + 0.55;
          sampleText = `${batEval.text} · ${pitEval.text}`;
          playingTimeNote = '1군 투타겸업 실전 활약';
        } else if (batEval) {
          qualifiedSample = true;
          perfScore = batEval.perf + 0.25;
          sampleText = batEval.text;
          playingTimeNote = `투타겸업 ${batEval.note}`;
        } else if (pitEval) {
          qualifiedSample = true;
          perfScore = pitEval.perf + 0.25;
          sampleText = pitEval.text;
          playingTimeNote = `투타겸업 ${pitEval.note}`;
        } else if (isFuturesDevEligible && teamGames % futuresEvalInterval === 0) {
          const fs = p.futuresStats;
          const futG = fs?.G ?? 0;
          const futAb = fs?.AB ?? 0;
          const futOuts = fs?.outs ?? 0;
          if (fs && (futG >= 6 || futAb >= 18 || futOuts >= 15)) {
            let bestFutPerf = 0.2;
            const futParts: string[] = [];
            if (futAb >= 18) {
              const fBb = fs.BB ?? Math.round(futAb * 0.09);
              const fPa = Math.max(1, fs.PA ?? futAb + fBb);
              const fObp = (fs.H + fBb) / fPa;
              const fSlg = (fs.H + (fs.B2 ?? 0) + (fs.B3 ?? 0) * 2 + fs.HR * 3) / Math.max(1, futAb);
              const fOps = Math.max(0.4, Math.min(1.3, fObp + fSlg));
              const fOpsText = fOps >= 1 ? fOps.toFixed(3) : fOps.toFixed(3).replace(/^0/, '');
              bestFutPerf = Math.max(bestFutPerf, (fOps - 0.70) * 5.2 + 0.45);
              futParts.push(`2군 타격 OPS ${fOpsText}`);
            }
            if (futOuts >= 15) {
              const fEra = calcERA(fs.ER, futOuts) ?? 4.2;
              bestFutPerf = Math.max(bestFutPerf, (4.3 - fEra) * 0.65 + 0.45);
              futParts.push(`2군 투구 ${formatIP(futOuts)}이닝 ERA ${fEra.toFixed(2)}`);
            }
            qualifiedSample = true;
            isFuturesOnly = true;
            perfScore = bestFutPerf + (p.trainingFocus ? 0.35 : 0.15);
            sampleText = futParts.length > 0 ? futParts.join(' · ') : `2군 ${futG}G 투타 육성`;
            playingTimeNote = '투타겸업 2군 집중 육성';
          }
        }
      } else if (p.role === '타자') {
        const b = p.stats as BatterStats;
        const pa = b.PA ?? p.ktSeriesBatting?.PA ?? 0;
        const g1 = b.G ?? p.ktSeriesBatting?.G ?? 0;
        const isFirstTeamDevProspect =
          p.rosterTier === '1군' &&
          p.category === '국내' &&
          p.age <= 26 &&
          p.ability < 74 &&
          p.potential - p.ability >= 4;
        if (pa >= 25) {
          const src = b.PA !== null ? b : p.ktSeriesBatting!;
          const ops = calcOPS(src) ?? 0.72;
          const opsText = ops >= 1 ? ops.toFixed(3) : ops.toFixed(3).replace(/^0/, '');
          qualifiedSample = true;
          const rawPerf = (ops - 0.74) * 9.0;
          // 1군 유망주 소표본(75타석 미만) 부진 감쇠: 간헐적 출장 중 단기 부진으로 OVR이 급락하지 않도록 보호
          perfScore =
            rawPerf < 0 && isFirstTeamDevProspect && pa < 75
              ? rawPerf * Math.max(0.3, pa / 75)
              : rawPerf;
          sampleText = `${pa}타석 OPS ${opsText}`;
          playingTimeNote = pa >= 60 ? '1군 주전 출장' : '1군 실전 출장';
        } else if (
          isFirstTeamDevProspect &&
          teamGames % 20 === 0 &&
          (pa >= 10 || g1 >= 5 || (p.ability < 68 && Boolean(p.trainingFocus)))
        ) {
          const src = b.PA !== null ? b : p.ktSeriesBatting;
          const ops = src && pa >= 8 ? (calcOPS(src) ?? 0.70) : 0.72;
          qualifiedSample = true;
          // 1군 백업·대타·대주자 간헐 출장 유망주: 1군 훈련·동행 경험으로 어빌에 비례해 점진 성장
          perfScore = Math.max(-0.25, (ops - 0.70) * 3.5) + (p.trainingFocus ? 0.25 : 0.08);
          sampleText = pa > 0 ? `1군 ${g1}G ${pa}타석` : '1군 동행 훈련';
          playingTimeNote = '1군 육성·교체 출장';
        } else if (isFuturesDevEligible && teamGames % 20 === 0) {
          const fs = p.futuresStats;
          const futG = fs?.G ?? 0;
          const futAb = fs?.AB ?? 0;
          if (fs && (futG >= 8 || futAb >= 24)) {
            const fBb = fs.BB ?? Math.round(futAb * 0.09);
            const fPa = Math.max(1, fs.PA ?? futAb + fBb);
            const fObp = (fs.H + fBb) / fPa;
            const fSlg = (fs.H + (fs.B2 ?? 0) + (fs.B3 ?? 0) * 2 + fs.HR * 3) / Math.max(1, futAb);
            const fOps = Math.max(0.4, Math.min(1.3, fObp + fSlg));
            const fOpsText = fOps >= 1 ? fOps.toFixed(3) : fOps.toFixed(3).replace(/^0/, '');
            qualifiedSample = true;
            isFuturesOnly = true;
            // 실제 2군 퓨처스 성적 반영 (성적이 좋을수록 빠른 육성, 부진하면 정체)
            perfScore = (fOps - 0.72) * 5.2 + (p.trainingFocus ? 0.25 : 0);
            sampleText = `2군 ${futG}G OPS ${fOpsText}`;
            playingTimeNote = p.rosterTier === '육성' ? '육성 실전 경기' : '2군 실전 육성';
          }
        }
      } else {
        const ps = p.stats as PitcherStats;
        const outs = ps.outs ?? 0;
        const g1 = ps.G ?? 0;
        const isFirstTeamDevProspect =
          p.rosterTier === '1군' &&
          p.category === '국내' &&
          p.age <= 26 &&
          p.ability < 74 &&
          p.potential - p.ability >= 4;
        if (outs >= 24) {
          const era = calcERA(ps.ER, outs) ?? 4.2;
          const whip = calcWHIP(ps.H, ps.BB, outs) ?? 1.35;
          qualifiedSample = true;
          perfScore = getPitcherGrowthPerfScore(era, whip, outs);
          sampleText = `${formatIP(outs)}이닝 ERA ${era.toFixed(2)}`;
          playingTimeNote = outs >= 60 ? '1군 주축 등판' : '1군 마운드 출장';
        } else if (
          isFirstTeamDevProspect &&
          teamGames % 20 === 0 &&
          (outs >= 9 || g1 >= 4 || (p.ability < 68 && Boolean(p.trainingFocus)))
        ) {
          const era = outs >= 9 ? (calcERA(ps.ER, outs) ?? 4.2) : 4.2;
          qualifiedSample = true;
          perfScore = Math.max(-0.25, (4.35 - era) * 0.45) + (p.trainingFocus ? 0.25 : 0.08);
          sampleText = outs > 0 ? `1군 ${g1}G ${formatIP(outs)}이닝` : '1군 불펜 동행 훈련';
          playingTimeNote = '1군 육성·불펜 등판';
        } else if (isFuturesDevEligible && teamGames % 20 === 0) {
          const fs = p.futuresStats;
          const futOuts = fs?.outs ?? 0;
          if (fs && futOuts >= 21) {
            const fEra = calcERA(fs.ER, futOuts) ?? 4.2;
            qualifiedSample = true;
            isFuturesOnly = true;
            perfScore = (4.2 - fEra) * 0.65 + (p.trainingFocus ? 0.25 : 0);
            sampleText = `2군 ${formatIP(futOuts)}이닝 ERA ${fEra.toFixed(2)}`;
            playingTimeNote = p.rosterTier === '육성' ? '육성 실전 등판' : '2군 실전 육성';
          }
        }
      }

      if (!qualifiedSample) continue;
      p.lastEvaluatedAtTeamGames = teamGames;

      // #1 & #8: Realistic KBO aging, injury-history decline & anti-inflation rookie growth curve
      const injuryDrag = Math.min(1.4, (p.injuryHistoryCount ?? 0) * 0.28);
      const rookieLeaderBoost =
        p.age <= 24 ? (career.teams[teamId].leadership?.rookieAdaptationBonus ?? 0) * 0.06 : 0;
      const effFacilityContrib = facilityContribution;

      let ageBias = 0;
      if (p.age <= 22) ageBias = 0.22;
      else if (p.age <= 26) ageBias = 0.10;
      else if (p.age <= 30) ageBias = 0.0;
      else if (p.age <= 33) ageBias = -0.25 - injuryDrag * 0.32;
      else if (p.age <= 36) ageBias = -0.68 - injuryDrag * 0.5;
      else ageBias = -1.15 - injuryDrag * 0.65;

      const headroom = Math.max(0, p.potential - p.ability);
      const rawPotBonus = p.age <= 23 ? Math.min(0.65, headroom * 0.026) : p.age <= 27 ? Math.min(0.50, headroom * 0.020) : 0;
      const potentialBonus = isTwoWayPlayer && p.age <= 27 ? Number((rawPotBonus * 1.45).toFixed(3)) : rawPotBonus;

      // Training focus alignment bonus (투타겸업 선수는 투·타 모든 집중훈련 종목과 시너지)
      const focusMatched = isTrainingFocusMatched(p);
      const trainingBonus = focusMatched ? (isTwoWayPlayer ? 0.36 : 0.22) : 0;

      const roleCoachBonus = isTwoWayPlayer
        ? Math.max(coachProf.hitCoachBonus, coachProf.pitchCoachBonus) +
          Math.min(coachProf.hitCoachBonus, coachProf.pitchCoachBonus) * 0.35 +
          coachProf.managerBonus
        : (p.role === '타자' ? coachProf.hitCoachBonus : coachProf.pitchCoachBonus) + coachProf.managerBonus;
      const coachContribution = Number(roleCoachBonus.toFixed(2));

      const ootpPers = ensurePlayerOotpRatingsInPlace(p).personality;
      const workEthicEdge = (ootpPers.workEthic - 60) * 0.012; // -0.42..+0.45
      const profEdge = (ootpPers.professionalism - 60) * 0.008;
      const durabilityEdge = p.age >= 32 ? (ootpPers.durability - 65) * 0.009 : 0;

      const twoWayGrowthMomentum = isTwoWayPlayer && p.age <= 27 && headroom >= 2 ? 0.35 : 0;

      // 1군 출전량(0~1)·적응도, 성장 유형, 2군 수준 적합도 반영
      const batPaFor = (s: Player['stats'] | Player['twoWayAltStats']) => (s && 'AB' in s ? (s.PA ?? 0) : 0);
      const pitOutsFor = (s: Player['stats'] | Player['twoWayAltStats']) => (s && 'outs' in s ? (s.outs ?? 0) : 0);
      const firstTeamWorkload = isFuturesOnly
        ? 0
        : Math.min(
            1,
            Math.max(batPaFor(p.stats), batPaFor(p.twoWayAltStats)) / (teamGames * 2.4) +
              Math.max(pitOutsFor(p.stats), pitOutsFor(p.twoWayAltStats)) / (teamGames * 1.5)
          );
      if (!isFuturesOnly && p.rosterTier === '1군' && tracksFirstTeamAdaptation(p, career.season)) {
        advanceFirstTeamAdaptationInPlace(p, {
          regular: firstTeamWorkload >= 0.5,
          adaptability: ootpPers.adaptability ?? 60,
          clubSupport: career.teams[teamId].leadership?.rookieAdaptationBonus ?? 0,
        });
      }
      const growthTypeBias = getGrowthTypeAgeBias(p.growthCurveProfile, p.age);
      const experienceBonus = getFirstTeamExperienceBonus(p, headroom, firstTeamWorkload);
      const futuresFitBonus = isFuturesOnly ? getFuturesLevelFitBonus(p.ability, Boolean(p.trainingFocus)) : 0;
      const firstTeamProspectDevBonus =
        !isFuturesOnly && p.rosterTier === '1군' && p.category === '국내' && p.age <= 26 && headroom >= 4
          ? getFirstTeamProspectDevBonus(p.ability, Boolean(p.trainingFocus))
          : 0;

      const combined =
        perfScore +
        growthTypeBias +
        experienceBonus +
        futuresFitBonus +
        firstTeamProspectDevBonus +
        ageBias +
        potentialBonus +
        trainingBonus +
        coachContribution +
        effFacilityContrib +
        rookieLeaderBoost +
        workEthicEdge +
        profEdge +
        durabilityEdge +
        twoWayGrowthMomentum -
        (p.age <= 25 && (p.injuryHistoryCount ?? 0) >= 2 ? 0.45 : 0) +
        (rng.next() - 0.5) * 0.65;

      let delta = 0;
      if (isFuturesOnly) {
        // 2군·육성 실전 성장: 일반 유망주는 시즌 최대 +3(OVR 72 미만, 20경기 주기), 투타겸업 유망주는 양면 실전 육성으로 최대 +4(OVR 74 미만)
        const futThresh = isTwoWayPlayer ? 1.05 : 1.2;
        const futCap = isTwoWayPlayer ? 4 : 3;
        const futOvrLimit = isTwoWayPlayer ? 74 : 72;
        const futHeadroomMin = isTwoWayPlayer ? 2 : 3;
        if (combined >= futThresh && p.seasonRatingDelta < futCap && p.ability < futOvrLimit && headroom >= futHeadroomMin) {
          delta = isTwoWayPlayer && combined >= 2.25 && headroom >= 6 && p.seasonRatingDelta <= futCap - 2 ? 2 : 1;
        }
      } else {
        // OVR 80+ 최상위 구간일수록 추가 상승 기준을 높이고, 저어빌 1군 육성 유망주는 어빌에 비례해 점진 상승 문턱 완화
        const isDeveloping1stProspect =
          p.category === '국내' && p.age <= 26 && headroom >= 4 && p.ability < 74;
        const basePosThreshold =
          p.ability >= 88
            ? 3.15
            : p.ability >= 84
              ? 2.75
              : p.ability >= 80
                ? 2.35
                : isDeveloping1stProspect && p.ability < 64
                  ? 1.32
                  : isDeveloping1stProspect && p.ability < 70
                    ? 1.48
                    : isDeveloping1stProspect
                      ? 1.62
                      : 1.75;
        const posThreshold =
          isTwoWayPlayer && p.age <= 27 && headroom >= 3
            ? Math.max(1.25, basePosThreshold - 0.40)
            : basePosThreshold;
        const doubleJumpThresh = isTwoWayPlayer ? 2.65 : 3.35;
        const doubleJumpAgeMax = isTwoWayPlayer ? 26 : 24;
        const doubleJumpOvrMax = isTwoWayPlayer ? 80 : 76;
        const doubleJumpHeadroom = isTwoWayPlayer ? 5 : 7;
        const negThreshold =
          growthProtected
            ? -2.1
            : p.category === '국내' && p.age <= 25 && headroom >= 4 && p.ability < 72
              ? -1.95
              : -1.05;
        if (
          combined >= doubleJumpThresh &&
          p.age <= doubleJumpAgeMax &&
          p.ability < doubleJumpOvrMax &&
          headroom >= doubleJumpHeadroom
        ) {
          delta = 2;
        } else if (combined >= posThreshold && p.age <= 34) delta = 1;
        else if (combined >= Math.max(2.15, posThreshold + 0.4) && p.age >= 35) delta = 1;
        else if (combined <= -2.05 && p.age >= 33) delta = -2;
        else if (combined <= negThreshold || (p.age >= 32 && combined <= -0.85)) delta = -1;
      }

      // 성적이 부진하거나 출장 비중이 적어도 1군에서 실전을 경험하는 유망주는 20경기마다 경험 성장 기회를 얻음
      let isExperienceGrowth = false;
      if (!isFuturesOnly && delta <= 0 && teamGames % 20 === 0) {
        const expChance = getExperienceGrowthChance({
          player: p,
          headroom,
          workload: Math.max(firstTeamWorkload, playingTimeNote.includes('육성') ? 0.12 : 0),
          trainingMatched: Boolean(focusMatched),
          coachBonus: coachContribution,
        });
        if (expChance > 0 && rng.next() < expChance) {
          delta = 1;
          isExperienceGrowth = true;
        }
      }

      if (delta === 0) continue;

      // 시즌당 최대 변동 폭 제한 (신인 포함 시즌 중 과속 성장 방지 · 투타겸업 젊은 유망주는 양면 실전 보정 +2 적용)
      const basePosCap = isFuturesOnly
        ? isTwoWayPlayer
          ? 4
          : 3
        : !isFuturesOnly && perfScore >= 2.6 && p.age <= (isTwoWayPlayer ? 26 : 24)
          ? isTwoWayPlayer
            ? 5
            : 3
          : isTwoWayPlayer && p.age <= 27
            ? 4
            : 2;
      const maxPosCap =
        p.ability >= 84
          ? Math.min(basePosCap, isTwoWayPlayer && p.age <= 27 ? 2 : 1)
          : p.ability >= 80
            ? Math.min(basePosCap, isTwoWayPlayer && p.age <= 27 ? 3 : 2)
            : basePosCap;
      const maxNegCap = growthProtected ? -ROOKIE_MAX_SEASON_DECLINE : p.age >= 35 ? -5 : -4;
      if (p.seasonRatingDelta + delta > maxPosCap) delta = Math.max(0, maxPosCap - p.seasonRatingDelta);
      if (p.seasonRatingDelta + delta < maxNegCap) delta = Math.min(0, maxNegCap - p.seasonRatingDelta);
      if (delta === 0) continue;

      // #8: 성적·부상·출전기회·훈련환경에 따른 잠재력(potential) 자체 변동 (90+ 인플레이션 방지)
      const prevPotential = p.potential;
      let potDelta = 0;
      // 단기 성적 부진만으로는 잠재력이 내려가지 않음 — 여러 시즌 연속 성장 정체가 확인된 선수만 허용
      const longTermStagnant = (p.stagnantSeasons ?? 0) >= STAGNANT_SEASONS_FOR_POT_DECLINE && !growthProtected;
      if (!isFuturesOnly && perfScore >= 2.2 && p.age <= 26 && p.potential < 91 && rng.next() < 0.35) {
        const nextPot = Math.min(92, p.potential + 1);
        potDelta = nextPot - prevPotential;
        p.potential = nextPot;
        if (potDelta > 0) p.potentialTrend = '급상승';
      } else if (
        (longTermStagnant && !isFuturesOnly && perfScore <= -1.55 && p.age <= 26 && rng.next() < 0.4) ||
        (longTermStagnant && !isFuturesOnly && perfScore <= -1.7 && p.age >= 27) ||
        (delta < 0 && p.age >= 34) ||
        ((p.injuryHistoryCount ?? 0) >= 3 && delta < 0)
      ) {
        const postDeclineFloor = Math.max(45, Math.max(35, p.ability + Math.min(0, delta)));
        const nextPot = Math.max(postDeclineFloor, p.potential - 1);
        potDelta = nextPot - prevPotential;
        p.potential = nextPot;
        if (potDelta < 0) p.potentialTrend = p.age <= 25 ? '정체' : '하락';
      }

      const prevAbility = p.ability;
      let nextAbility = Math.max(35, Math.min(99, prevAbility + delta));
      // 전역 불변식: OVR은 절대 POT를 초과할 수 없음 (v18 POT는 전성기 예상 상한이며 모두 도달하는 것은 아님)
      if (nextAbility > p.potential) {
        nextAbility = p.potential;
        delta = nextAbility - prevAbility;
      }
      if (delta === 0 && potDelta === 0) continue;

      p.seasonRatingDelta += delta;

      const signed = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`;
      const reasonParts: string[] = [playingTimeNote];
      if (delta < 0) {
        // 하락 사유를 맨 앞에 표시: 훈련·코치 가점보다 감점이 커서 내려간 것임을 분명히 함
        const ageDrag = ageBias + Math.min(0, growthTypeBias);
        const perfIsMain = perfScore <= ageDrag;
        reasonParts.push(
          perfIsMain
            ? `하락 주원인: 시즌 성적 부진(${sampleText}, ${signed(perfScore)})`
            : `하락 주원인: 나이에 따른 기량 저하(${p.age}세, ${signed(ageDrag)})`
        );
        if (perfIsMain && ageDrag <= -0.2) reasonParts.push(`나이 감점(${signed(ageDrag)})`);
        if (!perfIsMain && perfScore <= -0.2) reasonParts.push(`시즌 성적 감점(${signed(perfScore)})`);
        reasonParts.push(`종합 판정 ${signed(combined)}`);
      } else if (delta > 0 && !isExperienceGrowth && perfScore >= 0.2) {
        reasonParts.push(`시즌 성적(${signed(perfScore)})`);
      }
      if (isExperienceGrowth) reasonParts.push('1군 출전 경험 성장');
      if (potDelta !== 0) {
        const potCause =
          potDelta > 0
            ? '성적 반영'
            : p.age >= 34
              ? '노쇠화'
              : longTermStagnant
                ? '장기 성장 정체'
                : '잦은 부상 이력';
        reasonParts.push(`${potCause} 잠재력 ${potDelta > 0 ? `+${potDelta}` : potDelta} (현재 잠재 ${p.potential})`);
      }
      if (delta > 0 && p.age <= 26) {
        reasonParts.push(`유망주 성장곡선(${p.age}세 · 잠재여유 +${headroom})`);
      } else if (delta < 0 && p.age >= 34) {
        reasonParts.push(`베테랑 노쇠화 구간(${p.age}세)`);
      }
      if (focusMatched && p.trainingFocus) {
        reasonParts.push(`${p.trainingFocus} 집중훈련(+${trainingBonus.toFixed(2)})`);
      }
      if (coachContribution !== 0) {
        reasonParts.push(
          `${p.role === '타자' ? '타격코치' : '투수코치'} 지도(${coachContribution > 0 ? `+${coachContribution}` : coachContribution})`
        );
      }
      if (facilityContribution > 0) {
        reasonParts.push(`아카데미 Lv.${academyLevel}(+${facilityContribution})`);
      }
      if (ootpPers.workEthic >= 76 && delta > 0) {
        reasonParts.push(`높은 훈련 태도(${ootpPers.workEthic})`);
      }

      // OOTP 개별 세부 능력치(현재·잠재·구종·수비·주루) 단계적 변화 + OVR/POT 공식 재산출 + 성장 이력 기록
      // (p.potential은 위에서 이미 potDelta가 반영되어 있으므로 정확한 prevPotential 원복 후 전달)
      p.ability = prevAbility;
      p.potential = prevPotential;
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: career.season,
        date,
        ovrDelta: delta,
        potDelta,
        reason: reasonParts.join(' · '),
        rng,
      });

      logs.push({
        id: `gr-r${round}-${p.id}`,
        date,
        round,
        teamId,
        playerId: p.id,
        playerName: p.name,
        age: p.age,
        sampleText,
        prevAbility,
        form: p.form,
        delta,
        nextAbility,
        trainingFocus: p.trainingFocus,
        coachContribution,
        facilityContribution,
        playingTimeNote,
        reason: reasonParts.join(' · '),
      });
    }
  }

  return logs;
}

function computeRealisticGameAttendance(
  career: CareerSave,
  params: {
    homeTeam: TeamId;
    awayTeam: TeamId;
    date: string;
    round: number;
    isPostseason: boolean;
    postseasonRound?: CareerSave['postseason']['currentRound'];
    weather?: GameRecord['weather'];
    seriesNewsAttMult?: number;
    stadiumLevel?: number;
    stadCondMult?: number;
    rng: SeededRng;
  }
): {
  spectators: number;
  capacity: number;
  attendanceRatio: number;
  isSellout: boolean;
} {
  const {
    homeTeam,
    awayTeam,
    date,
    round,
    isPostseason,
    postseasonRound,
    weather,
    seriesNewsAttMult = 1.0,
    stadiumLevel = 1,
    stadCondMult = 1.0,
    rng,
  } = params;

  const homeInfo = KBO_TEAMS[homeTeam];
  const awayInfo = KBO_TEAMS[awayTeam];
  const effectiveStadium = getEffectiveTeamStadium(career, homeTeam);
  const capacity = Math.max(10000, effectiveStadium.capacity || homeInfo.capacity || 18000);

  if (isPostseason) {
    // 한국시리즈는 전 경기 매진, 와일드카드·준PO·PO는 94~100% 만원 관중
    const psRatio =
      postseasonRound === 'KOREAN_SERIES'
        ? 1.0
        : Math.min(1.0, 0.94 + rng.next() * 0.08);
    const spectators = Math.round(capacity * psRatio);
    return {
      spectators,
      capacity,
      attendanceRatio: psRatio,
      isSellout: spectators >= Math.round(capacity * 0.995),
    };
  }

  const homeTeamState = career.teams[homeTeam];
  const awayTeamState = career.teams[awayTeam];
  const homePop = Math.max(0.55, Math.min(1.15, (homeTeamState?.popularity ?? homeInfo.basePopularity ?? 72) / 100));
  const awayPop = Math.max(0.55, Math.min(1.15, (awayTeamState?.popularity ?? awayInfo.basePopularity ?? 72) / 100));
  const sentimentMult = 0.88 + ((homeTeamState?.fanSentiment ?? 65) / 100) * 0.28;
  const isUserHome = homeTeam === career.playerTeamId;
  const tPolicy = isUserHome
    ? TICKET_PRICE_CONFIG[career.finances.ticketPricePolicy ?? '표준']
    : TICKET_PRICE_CONFIG['표준'];
  const rivalryProfile = getRivalryEffectProfile(career, awayTeam, homeTeam);
  const rivalryMult = rivalryProfile ? rivalryProfile.attendanceMult : 1.0;
  const demandMult = homeInfo.ticketDemandMultiplier ?? 1.0;
  // 인기 원정 구단 방문 시 원정 응원석 동원 효과 (+0% ~ +12%)
  const awayVisitorMult = 0.98 + Math.max(0, awayPop - 0.65) * 0.28 + Math.max(0, (awayInfo.ticketDemandMultiplier ?? 1.0) - 1.0) * 0.25;

  // 요일 보정 (금 +8%, 토·일 +16%)
  let weekdayMult = 1.0;
  const dm = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dm) {
    const dow = new Date(Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]))).getUTCDay();
    if (dow === 0 || dow === 6) weekdayMult = 1.16;
    else if (dow === 5) weekdayMult = 1.08;
  }

  // 개막 시리즈 / 막판 순위 경쟁 흥행 보정
  const seasonEventMult = round <= 6 || round >= 126 ? 1.08 : 1.0;

  // 우천 시 야외 구장 소폭 감소 (돔 구장 제외)
  const isRainy = Boolean(weather && !effectiveStadium.isDome && /비|우천|소나기/.test(weather.condition ?? ''));
  const weatherMult = isRainy ? 0.91 : 1.0;

  const newsMult = isUserHome ? seriesNewsAttMult : 1.0;
  const levelBonus = isUserHome ? (stadiumLevel - 1) * 0.025 : 0;
  const condMult = isUserHome ? stadCondMult : 1.0;

  const rawRatio =
    homePop *
      demandMult *
      awayVisitorMult *
      sentimentMult *
      newsMult *
      tPolicy.attendanceMult *
      rivalryMult *
      weekdayMult *
      seasonEventMult *
      weatherMult *
      condMult *
      (0.76 + rng.next() * 0.2) +
    levelBonus;

  const attendanceRatio = Math.min(1.0, Math.max(0.42, rawRatio));
  const spectators = Math.round(capacity * attendanceRatio);

  return {
    spectators,
    capacity,
    attendanceRatio,
    isSellout: spectators >= Math.round(capacity * 0.99),
  };
}

function simulateRegularGames(
  career: CareerSave,
  maxGamesToRun: number,
  options?: { lockedPlan?: LockedGameLineupPlan }
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (career.pendingAwardsCeremonySeason === career.season) {
    throw new Error(
      `${career.season} KBO 시즌 시상식 확인을 완료하고 오프시즌 단장 업무를 모두 마쳐야 경기를 진행할 수 있습니다.`
    );
  }
  if (career.phase === 'OFFSEASON') {
    throw new Error(
      '오프시즌 필수 업무를 모두 완료하고 단장 최종 개막 승인을 마쳐야 차기 시즌 경기를 진행할 수 있습니다.'
    );
  }
  if (career.phase !== 'REGULAR_SEASON') {
    throw new Error('정규시즌 단계에서만 정규시즌 시뮬레이션을 실행할 수 있습니다.');
  }
  if (career.currentSeriesIndex >= career.schedule.length) {
    throw new Error(`모든 정규시즌 ${career.totalRegularGames}경기가 이미 완료되었습니다.`);
  }

  const backupSnapshot = career;
  const next = cloneCareer(career);
  ensureSeasonPlayerArcsInPlace(next);
  ensureStadiumSystemInPlace(next);
  const rng = new SeededRng(next.rngState);

  // 직전 경기/시리즈 시뮬레이션 전 정규시즌 구단별 순위 스냅샷 (순위 상승·하락 ▲▼ 표시용)
  if (next.gamesPlayed > 0 && next.gamesLedger.length > 0) {
    const prevRows = computeStandings(next.gamesLedger, getActiveTeamIds(next));
    const snap: Partial<Record<TeamId, number>> = {};
    for (const row of prevRows) {
      snap[row.teamId] = row.rank;
    }
    next.previousStandingsRanks = snap;
  }

  const series = next.schedule[next.currentSeriesIndex];
  const seriesLength = Math.max(1, series.dates.length);
  const remainingCount = seriesLength - series.completedRounds;
  if (remainingCount <= 0) {
    next.currentSeriesIndex += 1;
    return { nextCareer: next, backupSnapshot };
  }

  const gamesToRunNow = Math.min(remainingCount, maxGamesToRun);
  const startOffset = series.completedRounds;
  const endOffset = startOffset + gamesToRunNow;

  const allNewGames: GameRecord[] = [];
  const playerTeamGames: GameRecord[] = [];
  const newInjuries: InjuryLog[] = [];
  const newGrowths: GrowthLog[] = [];
  const stadiumSettlementByGameId = new Map<
    string,
    { clubTicketShareBillion: number; clubAncillaryRevenueBillion: number; gameOperatingCostBillion: number }
  >();

  const inv = next.finances.investments ?? DEFAULT_INVESTMENTS;
  const stadiumMult = 1 + (inv.stadiumLevel - 1) * 0.05;
  const marketingMult = 1 + (inv.marketingLevel - 1) * 0.07;
  const activeSponsorForMerch =
    next.finances.sponsor &&
    next.finances.sponsor.status !== '만료' &&
    (next.finances.sponsor.yearsRemaining ?? 1) > 0
      ? next.finances.sponsor
      : null;
  const sponsorMerchMult = 1 + (activeSponsorForMerch?.merchBoostPct ?? 0) / 100;

  const myTopStars = Object.values(next.players)
    .filter((p) => p.teamId === next.playerTeamId && p.rosterTier === '1군')
    .sort((a, b) => b.ability - a.ability)
    .slice(0, 3);
  const starAvg =
    myTopStars.length > 0
      ? myTopStars.reduce((s, p) => s + p.ability, 0) / myTopStars.length
      : 78;
  const starBoost = Math.max(0.9, Math.min(1.15, starAvg / 80));

  let seriesTicketBillion = 0;
  let seriesStadiumAncillaryBillion = 0;
  let seriesStadiumOpDeltaBillion = 0;
  let seriesUniformBillion = 0;
  let seriesSpectators = 0;
  let seriesHomeSpectators = 0;
  let seriesAwaySpectators = 0;
  let seriesHomeGames = 0;
  let seriesSellouts = 0;
  let seriesUniformUnits = 0;

  // #9: Realistic KBO Monday rest day / All-Star Break recovery & away travel fatigue (only at series start offset === 0)
  if (startOffset === 0) {
    if (series.isAllStarBreakBefore) {
      // 실제 KBO 공식 올스타전 날짜(올스타 브레이크 기간) — 후반기 개막 직전 전반기 순수 성적으로 자동 개최
      maybeRunKboAllStarEventInPlace(next, rng, { forceOnAllStarBreak: true });
      for (const p of Object.values(next.players)) {
        if (p.fatigue > 0) p.fatigue = Math.max(0, p.fatigue - 26);
      }
      applyOffDayPitcherRecoveryInPlace(next, 3);
    } else if (series.hasMondayRestBefore) {
      for (const p of Object.values(next.players)) {
        if (p.fatigue > 0) p.fatigue = Math.max(0, p.fatigue - 12);
      }
      applyOffDayPitcherRecoveryInPlace(next, 1);
    }

    const seriesTravelKm = series.travelDistanceKm ?? 150;
    if (seriesTravelKm >= 220) {
      for (const m of series.matchups) {
        const dist = computeTravelDistanceKm(m.away, m.home);
        if (dist >= 220) {
          for (const p of Object.values(next.players)) {
            if (p.teamId === m.away && p.rosterTier === '1군') {
              p.fatigue = Math.min(95, p.fatigue + 3);
            }
          }
        }
      }
    }
  }

  // Track matchups experiencing a rainout -> Doubleheader on Game 3 date (#9)
  // 1경기씩 진행(simulateNextRegularGame) 시에도 2차전 더블헤더 편성 상태를 시리즈 객체에 보존
  const doubleheaderMatchupKeys = new Set<string>(series.doubleheaderMatchupKeys ?? []);
  const seriesNewsAttMult = Math.max(0.82, Math.min(1.22, 1 + (next.newsAttendanceBoostPct ?? 0) / 100));

  for (let offset = startOffset; offset < endOffset; offset++) {
    const round = series.startRound + offset;
    const rawDate = series.dates[offset] ?? series.dates[series.dates.length - 1];

    // Release national team players whose tournament call-up window has finished (#5)
    releaseReturnedNationalTeamPlayers(next, next.gamesPlayed, rawDate);

    // 더블헤더 2차전(offset === 2)은 1차전과 동일 일자에 연속 개최되므로 야간 회복·재활·컨디션 회귀 중복 적용 제외
    const dhGame2Teams = new Set<TeamId>();
    if (offset === 2) {
      for (const m of series.matchups) {
        if (doubleheaderMatchupKeys.has(`${m.away}-${m.home}`)) {
          dhGame2Teams.add(m.away);
          dhGame2Teams.add(m.home);
        }
      }
    }
    advanceDailyRecoveryAndInjuries(next, dhGame2Teams.size > 0 ? dhGame2Teams : undefined);
    // 사용자 구단 부상 말소 선수 완치 후 1군 자동 복귀 (재등록 제한 10일·등록 정원 유지)
    autoRecallHealedInjuryDemotedPlayersInPlace(next);
  // 구단 합류·이적 가상 외국인 구단 유니폼 프로필 배정 동기화
  syncVirtualForeignTeamPortraitsInPlace(next);

    // Other clubs automatically call up healthy 2군 depth when 1군 players suffer medium/long injuries
    for (const tid of getActiveTeamIds(next)) {
      if (tid === next.playerTeamId) continue;
      const t = next.teams[tid];
      if (!t) continue;
      const teamPlayers = Object.values(next.players).filter((p) => p.teamId === tid);
      const injuredFirst = teamPlayers.filter(
        (p) => p.rosterTier === '1군' && p.injury && p.injury.daysRemaining >= 7
      );
      for (const injP of injuredFirst) {
        injP.rosterTier = '2군';
        injP.gameDayActive = false;
        t.lineupOrder = t.lineupOrder.filter((id) => id !== injP.id);
        t.benchOrder = t.benchOrder.filter((id) => id !== injP.id);
        t.rotationOrder = t.rotationOrder.filter((id) => id !== injP.id);
        t.bullpenOrder = t.bullpenOrder.filter((id) => id !== injP.id);
        if (t.lineupPositions) delete t.lineupPositions[injP.id];

        const needsSp = injP.role === '투수' && t.rotationOrder.length < 5;
        const asiaCapForInj = getActiveKboRuleModifiers(next).asiaQuotaLimit;
        const foreignLimInj = getTeamForeignQuotaLimits(next, tid, asiaCapForInj);
        const canCallupInjRep = (c: Player): boolean => {
          if (c.category === '국내') return true;
          const firstForeigns = teamPlayers.filter(
            (x) => x.rosterTier === '1군' && x.category === '외국인'
          );
          if (c.category === '외국인') {
            if (firstForeigns.length >= foreignLimInj.maxRegular) return false;
            const sameRoleCount = firstForeigns.filter((x) => x.role === c.role).length;
            const roleLimit =
              foreignLimInj.maxRegular >= 4
                ? c.role === '투수' ? 3 : 2
                : c.role === '투수' ? 2 : 1;
            return sameRoleCount < roleLimit;
          }
          if (c.category === '아시아쿼터') {
            const firstAsia = teamPlayers.filter(
              (x) => x.rosterTier === '1군' && x.category === '아시아쿼터'
            ).length;
            return firstAsia < foreignLimInj.maxAsiaQuota;
          }
          return true;
        };
        const replacement = teamPlayers
          .filter(
            (c) =>
              c.rosterTier === '2군' &&
              c.role === injP.role &&
              !c.injury &&
              !isMilitaryServing(c.militaryStatus) &&
              !c.overseasTrainingLocation &&
              !isPlayerOnNationalTeamDuty(c, next.gamesPlayed) &&
              canCallupInjRep(c)
          )
          .sort((a, b) => {
            const aNaturalSp = a.position === 'SP' || (Boolean(a.isTwoWay) && a.twoWaySecondaryPosition === 'SP');
            const bNaturalSp = b.position === 'SP' || (Boolean(b.isTwoWay) && b.twoWaySecondaryPosition === 'SP');
            const aSpBonus = needsSp && aNaturalSp ? 1000 : 0;
            const bSpBonus = needsSp && bNaturalSp ? 1000 : 0;
            return b.ability + bSpBonus - (a.ability + aSpBonus);
          })[0];
        if (replacement) {
          replacement.rosterTier = '1군';
          replacement.gameDayActive = true;
          if (replacement.role === '투수') {
            const isReplacementNaturalSp =
              replacement.position === 'SP' ||
              (Boolean(replacement.isTwoWay) && replacement.twoWaySecondaryPosition === 'SP');
            if (isReplacementNaturalSp && t.rotationOrder.length < 5) {
              replacement.pitchRole = '선발';
              t.rotationOrder.push(replacement.id);
            } else {
              t.bullpenOrder.push(replacement.id);
            }
          } else if (t.lineupOrder.length < 9) {
            t.lineupOrder.push(replacement.id);
            t.lineupPositions[replacement.id] = replacement.position;
          } else {
            t.benchOrder.push(replacement.id);
          }
        }
      }
      // 매 라운드 부상·복귀 이후 AI 핵심/외국인 복귀 + 5선발 보장 + KBO 1군 정원(등록 30명/9월 34명) 준수
      reconcileAiFirstTeamRosterInPlace(next, tid, rawDate);
    }
    // 사용자 구단은 출장 정원을 넘긴 경우에만 초과분을 출장 제외로 정리 (등록·단장 편성은 유지)
    normalizeGameDayActiveInPlace(next, next.playerTeamId, { dateIso: rawDate });

    // AI 감독 경기력·컨디션 기반 주기적 라인업/선발 로테이션 조정 (매 9경기)
    if (round > 0 && round % 9 === 0) {
      adjustAiLineupsAndRotationByFormInPlace(next, round);
      // 로테이션 조정 중 2군 선발이 올라와 등록 정원을 넘긴 AI 구단은 당일 바로 정리
      const regCap = getKboFirstTeamLimits(next, rawDate).maxRegistered;
      for (const tid of getActiveTeamIds(next)) {
        const regCount = Object.values(next.players).filter((p) => p.teamId === tid && p.rosterTier === '1군').length;
        if (regCount > regCap) reconcileAiFirstTeamRosterInPlace(next, tid, rawDate);
      }
    }

    for (const matchup of series.matchups) {
      const mKey = `${matchup.away}-${matchup.home}`;
      const isOutdoor = !getEffectiveTeamStadium(next, matchup.home).isDome;
      if (seriesLength >= 3 && offset === 1 && isOutdoor && rng.next() < 0.045) {
        doubleheaderMatchupKeys.add(mKey);
        series.doubleheaderMatchupKeys = Array.from(doubleheaderMatchupKeys);
      }
      const isDh = doubleheaderMatchupKeys.has(mKey) && (offset === 1 || offset === 2);
      const dhGameNo: 1 | 2 | undefined = isDh ? (offset === 1 ? 1 : 2) : undefined;
      const gameDate = isDh ? (series.dates[2] ?? rawDate) : rawDate;

      const res = simulateSingleGame(next, rng, {
        round,
        date: gameDate,
        awayTeam: matchup.away,
        homeTeam: matchup.home,
        isPostseason: false,
        isDoubleheader: isDh,
        isDoubleheaderGame2: dhGameNo === 2,
        lockedPlan: offset === startOffset ? options?.lockedPlan : undefined,
      });

      if (isDh && dhGameNo) {
        res.game.isDoubleheader = true;
        res.game.doubleheaderGameNo = dhGameNo;
        res.game.isRainoutRescheduled = dhGameNo === 1;
        const dhNote = `우천 취소 → 더블헤더 ${dhGameNo}차전 편성 (${gameDate})`;
        res.game.substitutionNotes = [...(res.game.substitutionNotes ?? []), dhNote];
        if (dhGameNo === 2) {
          // Doubleheader game 2 adds slight extra fatigue to bullpen
          for (const p of Object.values(next.players)) {
            if ((p.teamId === matchup.away || p.teamId === matchup.home) && p.role === '투수' && p.rosterTier === '1군') {
              p.fatigue = Math.min(98, p.fatigue + 4);
            }
          }
        }
        if (matchup.away === next.playerTeamId || matchup.home === next.playerTeamId) {
          series.doubleheaderNote = `우천 취소로 ${gameDate} 더블헤더 1·2차전 진행`;
          series.rainoutCount = (series.rainoutCount ?? 0) + (dhGameNo === 1 ? 1 : 0);
        }
      }

      next.gamesLedger.push(res.game);
      allNewGames.push(res.game);
      if (matchup.away === next.playerTeamId || matchup.home === next.playerTeamId) {
        playerTeamGames.push(res.game);
      }

      if (res.newInjuries.length > 0) {
        next.injuryLogs.push(...res.newInjuries);
        if (next.injuryLogs.length > 200) {
          next.injuryLogs = next.injuryLogs.slice(-200);
        }
        newInjuries.push(...res.newInjuries);
      }

      // #7 & #4: Dynamic 17-factor stadium attendance & single-settlement stadium finance (중복 정산 원천 차단)
      const diffRevMult = (DIFFICULTY_CONFIG[next.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움']).revenueTightness;
      const mktCondMult = getFacilityEffectivenessMult(next.finances.facilityCondition?.marketing);

      const gameRivalryProfile = getRivalryEffectProfile(next, matchup.away, matchup.home);
      const dynAtt = computeDynamicGameAttendance(next, {
        homeTeam: matchup.home,
        awayTeam: matchup.away,
        date: gameDate,
        round,
        isPostseason: false,
        weather: res.game.weather,
        seriesNewsAttMult,
        rng,
      });
      res.game.attendance = dynAtt.spectators;
      res.game.isSellout = dynAtt.isSellout;
      res.game.stadiumId = dynAtt.stadiumId;
      res.game.stadiumName = dynAtt.stadiumName;

      const allBoxBatters = [
        ...(res.game.boxscore?.homeBatters ?? []),
        ...(res.game.boxscore?.awayBatters ?? []),
      ];
      const firstHitName = allBoxBatters.find((b) => b.H > 0)?.name;
      const firstHrName = allBoxBatters.find((b) => b.HR > 0)?.name;

      const stadiumSettlement = settleStadiumGameAttendanceAndFinanceInPlace(next, {
        game: res.game,
        dayContext: dynAtt.dayContext,
        effectiveCapacity: dynAtt.effectiveCapacity,
        maxCapacity: dynAtt.maxCapacity,
        isSellout: dynAtt.isSellout,
        firstHitPlayerName: firstHitName,
        firstHrPlayerName: firstHrName,
      });
      stadiumSettlementByGameId.set(res.game.id, {
        clubTicketShareBillion: stadiumSettlement.clubTicketShareBillion,
        clubAncillaryRevenueBillion: stadiumSettlement.clubAncillaryRevenueBillion,
        gameOperatingCostBillion: stadiumSettlement.gameOperatingCostBillion,
      });

      if (matchup.home === next.playerTeamId) {
        const ticketBillion = Number(
          (stadiumSettlement.clubTicketShareBillion * stadiumMult * diffRevMult).toFixed(3)
        );
        // 구장 부대수익 중 유니폼·굿즈(uniformBillion)와 중복되는 머천다이즈 비중을 제외해 순수 식음료·광고·명명권만 정산
        const ancillaryBillion = Number(
          (stadiumSettlement.clubAncillaryRevenueBillion * 0.55 * diffRevMult).toFixed(3)
        );
        const stadiumUpkeepDelta = Number(
          stadiumSettlement.gameOperatingCostBillion.toFixed(3)
        );
        seriesSpectators += dynAtt.spectators;
        seriesHomeSpectators += dynAtt.spectators;
        seriesHomeGames += 1;
        if (dynAtt.isSellout) seriesSellouts += 1;
        seriesTicketBillion += ticketBillion;
        seriesStadiumAncillaryBillion += ancillaryBillion;
        seriesStadiumOpDeltaBillion += stadiumUpkeepDelta;
      } else if (matchup.away === next.playerTeamId) {
        const hostInfo = KBO_TEAMS[matchup.home];
        // KBO 원정 구단 입장수입 28% 배분 반영 (실제 원정 구장 관중 수 정상 표기)
        const awayTicketBillion = Number(
          (
            (dynAtt.spectators * (hostInfo.ticketPriceAvg ?? 18000) * 0.56 * 0.28 * diffRevMult) /
            100_000_000
          ).toFixed(3)
        );
        seriesSpectators += dynAtt.spectators;
        seriesAwaySpectators += dynAtt.spectators;
        if (dynAtt.isSellout) seriesSellouts += 1;
        seriesTicketBillion += awayTicketBillion;
      }

      if (matchup.home === next.playerTeamId || matchup.away === next.playerTeamId) {
        const isHome = matchup.home === next.playerTeamId;
        const teamInfo = KBO_TEAMS[next.playerTeamId];
        const pop = next.teams[next.playerTeamId].popularity;
        const demandMult = teamInfo.ticketDemandMultiplier ?? 1.0;
        const rivalryMerchMult = gameRivalryProfile ? gameRivalryProfile.merchMult : 1.0;
        const baseUnits =
          (130 + pop * 2.0) * demandMult * (isHome ? 1.32 : 0.56) * (0.85 + rng.next() * 0.3);
        const unitsSold = Math.round(
          baseUnits * marketingMult * sponsorMerchMult * starBoost * rivalryMerchMult * mktCondMult * diffRevMult
        );
        const uniformBillion = Number(((unitsSold * 135000) / 100_000_000).toFixed(3));
        seriesUniformUnits += unitsSold;
        seriesUniformBillion += uniformBillion;
      }
    }

    series.completedRounds += 1;
    next.gamesPlayed += 1;

    // Check 10-game growth milestone
    const standingsNow = computeStandings(next.gamesLedger, getActiveTeamIds(next));
    const gamesByTeam = new Map<TeamId, number>();
    for (const row of standingsNow) gamesByTeam.set(row.teamId, row.games);

    const gLogs = runTenGameGrowthEvaluation(next, rng, gamesByTeam, round, rawDate);
    // 시즌 단위 구단 투자 프로그램: 사용자 구단 10경기 주기 효과
    const myGamesNow = gamesByTeam.get(next.playerTeamId) ?? 0;
    if (
      next.clubInvestments &&
      myGamesNow > 0 &&
      myGamesNow % 10 === 0 &&
      next.clubInvestments.lastAppliedGames !== `${next.season}:${myGamesNow}`
    ) {
      next.clubInvestments.lastAppliedGames = `${next.season}:${myGamesNow}`;
      applyClubInvestmentPeriodicEffectsInPlace(next, createClubInvestmentRng(next), rawDate);
    }
    const breakoutLogs = evaluateUnexpectedStarCheckpointsInPlace(next, rng, round, rawDate);
    const combinedGrowthLogs = breakoutLogs.length > 0 ? [...gLogs, ...breakoutLogs] : gLogs;
    if (combinedGrowthLogs.length > 0) {
      next.growthLogs.push(...combinedGrowthLogs);
      if (next.growthLogs.length > 300) {
        next.growthLogs = next.growthLogs.slice(-300);
      }
      newGrowths.push(...combinedGrowthLogs);
    }
  }

  ensureFranchiseState(next);
  const completedWholeSeries = series.completedRounds >= seriesLength;
  if (completedWholeSeries) {
    next.currentSeriesIndex += 1;
  }
  const activeTeamsNow = getActiveTeamIds(next);
  const playerStandings = computeStandings(next.gamesLedger, activeTeamsNow).find((r) => r.teamId === next.playerTeamId);
  next.gamesPlayed = playerStandings?.games ?? next.gamesPlayed;

  // 창단 제11구단 최초 경기·승리·홈런·완봉승 기록 자동 감지 (중복 발생 금지)
  if (next.expansion && playerTeamGames.length > 0) {
    for (const pg of playerTeamGames) {
      const opp = pg.awayTeam === '신생' ? pg.homeTeam : pg.awayTeam;
      const oppName = KBO_TEAMS[opp]?.shortName ?? opp;
      recordExpansionMilestoneInPlace(
        next,
        'FIRST_OPENING_DAY',
        '역사적인 창단 첫 개막전',
        `${next.expansion.profile.name}이(가) ${oppName} 상대로 역사적인 KBO 1군 첫 경기를 치렀습니다 (${pg.awayRuns}:${pg.homeRuns}).`,
        pg.date
      );
      if (pg.winner === '신생') {
        recordExpansionMilestoneInPlace(
          next,
          'FIRST_WIN',
          '창단 역사상 첫 승리',
          `${oppName}을(를) 꺾고 구단 역사상 첫 KBO 1군 승리를 거뒀습니다 (${pg.awayRuns}:${pg.homeRuns}).`,
          pg.date
        );
      }
      const myBatBox = pg.awayTeam === '신생' ? (pg.boxscore?.awayBatters ?? []) : (pg.boxscore?.homeBatters ?? []);
      const hrBatter = myBatBox.find((b) => b.HR > 0);
      if (hrBatter) {
        recordExpansionMilestoneInPlace(
          next,
          'FIRST_HR',
          '창단 첫 홈런',
          `${hrBatter.name} 선수가 ${oppName}전에서 구단 역사상 첫 홈런을 터뜨렸습니다.`,
          pg.date,
          hrBatter.name
        );
      }
      const myPitBox = pg.awayTeam === '신생' ? (pg.boxscore?.awayPitchers ?? []) : (pg.boxscore?.homePitchers ?? []);
      const oppRuns = pg.awayTeam === '신생' ? pg.homeRuns : pg.awayRuns;
      const shutoutStarter =
        !pg.isDraw &&
        pg.winner === '신생' &&
        oppRuns === 0 &&
        myPitBox.length === 1 &&
        ((myPitBox[0].SHO ?? 0) > 0 || (pg.isCalledGame ? myPitBox[0].outs >= 15 : myPitBox[0].outs >= 27))
          ? myPitBox[0]
          : null;
      if (shutoutStarter) {
        recordExpansionMilestoneInPlace(
          next,
          'FIRST_SHUTOUT',
          '창단 첫 완봉승',
          `${shutoutStarter.name} 투수가 ${oppName} 타선을 무실점으로 봉쇄하며 구단 첫 완봉승을 달성했습니다.`,
          pg.date,
          shutoutStarter.name
        );
      }
    }
  }
  const scheduledSeriesDate =
    series.dates[Math.min(series.completedRounds - 1, series.dates.length - 1)] ?? `${next.season}-05-01`;
  const seriesDate = playerTeamGames.reduce(
    (mx, g) => (g.date > mx ? g.date : mx),
    scheduledSeriesDate
  );

  // Release any national team players whose return round was reached on this game
  releaseReturnedNationalTeamPlayers(next, next.gamesPlayed, seriesDate);

  // Count rainouts & doubleheaders in window
  const rainoutCountInSeries = playerTeamGames.filter((g) => g.isRainoutRescheduled).length;
  const dhCountInSeries = playerTeamGames.filter((g) => g.isDoubleheader && g.doubleheaderGameNo === 1).length;
  next.rainoutCount = (next.rainoutCount ?? 0) + rainoutCountInSeries;
  next.doubleheaderCount = (next.doubleheaderCount ?? 0) + dhCountInSeries;

  // Simulate 2군 Futures League & rehab when a series finishes (or proportionally on single game)
  if (completedWholeSeries) {
    simulateFuturesSeriesAndRehab(next, rng, seriesDate);
  }

  // 실제 KBO 공식 올스타전 날짜 도달 시 (전반기 최종 시리즈 종료 직후 올스타 브레이크 진입 포함) 자동 개최
  maybeRunKboAllStarEventInPlace(next, rng, { currentDateOverride: seriesDate });

  const opponentTeam =
    playerTeamGames[0]?.awayTeam === next.playerTeamId
      ? playerTeamGames[0]?.homeTeam
      : playerTeamGames[0]?.awayTeam;
  const winsInSeries = playerTeamGames.filter((g) => g.winner === next.playerTeamId).length;
  const lossesInSeries = playerTeamGames.filter((g) => g.loser === next.playerTeamId).length;
  const drawsInSeries = playerTeamGames.filter((g) => g.isDraw).length;
  const seriesFraction = gamesToRunNow / 3;

  const activeSponsor =
    next.finances.sponsor &&
    next.finances.sponsor.status !== '만료' &&
    (next.finances.sponsor.yearsRemaining ?? 1) > 0
      ? next.finances.sponsor
      : null;

  const myTeamInfo = KBO_TEAMS[next.playerTeamId];
  const myEffectiveStadium = getEffectiveTeamStadium(next, next.playerTeamId);
  const avgHomeOcc =
    seriesHomeGames > 0 && seriesHomeSpectators > 0
      ? seriesHomeSpectators / (myEffectiveStadium.capacity * seriesHomeGames)
      : 0;
  const attendanceBonusBillion =
    activeSponsor && avgHomeOcc >= 0.75
      ? Number(((activeSponsor.attendanceBonusBillion ?? 0) * seriesFraction).toFixed(3))
      : 0;

  const seriesSponsorBillion = activeSponsor
    ? Number(
        (
          activeSponsor.perSeriesBonusBillion * seriesFraction +
          winsInSeries * activeSponsor.winBonusBillion +
          attendanceBonusBillion
        ).toFixed(3)
      )
    : 0;
  const roundedTicket = Number(seriesTicketBillion.toFixed(3));
  const roundedUniform = Number(seriesUniformBillion.toFixed(3));
  const roundedStadiumAncillary = Number(seriesStadiumAncillaryBillion.toFixed(3));
  const roundedStadiumOpDelta = Number(seriesStadiumOpDeltaBillion.toFixed(3));
  const seriesTotalBillion = Number(
    (roundedTicket + roundedUniform + seriesSponsorBillion + roundedStadiumAncillary).toFixed(3)
  );

  // #19 & #33: Itemized realistic club accounting (scaled cleanly for 1-game or 3-game window)
  const myFirstTeamPlayers = Object.values(next.players).filter(
    (p) => p.teamId === next.playerTeamId && p.rosterTier === '1군'
  );
  const avgFirstAbility =
    myFirstTeamPlayers.length > 0
      ? myFirstTeamPlayers.reduce((s, p) => s + p.ability, 0) / myFirstTeamPlayers.length
      : 74;
  const facilityMaintCost =
    ((inv.stadiumLevel - 1) + (inv.marketingLevel - 1) + (inv.academyLevel - 1) + (inv.medicalLevel - 1)) * 0.05;
  const rosterPayrollFactor = Math.max(-0.1, (avgFirstAbility - 74) * 0.08);
  // 구장 실운영비(roundedStadiumOpDelta)를 별도 합산하므로 기본 구단 운영비 계수를 0.85로 정규화해 이중계상 방지 (AI 구단 동일 기준)
  const fullSeriesOperatingCost = Math.max(
    1.05,
    myTeamInfo.operatingCostPerSeriesBillion * 0.85 + rosterPayrollFactor + facilityMaintCost
  );
  const seriesOperatingCost = Number((fullSeriesOperatingCost * seriesFraction).toFixed(3));
  const franchiseMerchInfo = computeClubFranchiseMerchandise(next, next.playerTeamId);
  const franchiseMerchDelta = Number((franchiseMerchInfo.perSeriesBillion * 0.52 * seriesFraction).toFixed(3));
  const merchCogsBillion = Number(((roundedUniform + franchiseMerchDelta) * 0.56).toFixed(3));
  const awayGamesCount = playerTeamGames.filter((g) => g.awayTeam === next.playerTeamId).length;
  const myAwayHost = playerTeamGames.find((g) => g.awayTeam === next.playerTeamId)?.homeTeam;
  const actualTravelKm = myAwayHost ? computeTravelDistanceKm(next.playerTeamId, myAwayHost) : 0;
  const travelCostBillion =
    awayGamesCount > 0
      ? Number((awayGamesCount * 0.11 + actualTravelKm * 0.001 * seriesFraction).toFixed(3))
      : 0;

  // #5 & #7: Realistic monthly payroll installment every 6 series (현역 선수 + 코치 + 방출 데드머니 분리 정산 · 이중지급 차단)
  let payrollCostBillion = 0;
  let deadMoneyInstallmentBillion = 0;
  if (completedWholeSeries && next.currentSeriesIndex % 6 === 0) {
    const activePlayersAnnualKrw = Object.values(next.players)
      .filter(
        (p) =>
          p.teamId === next.playerTeamId &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== '제외후보' &&
          p.rosterTier !== 'FA' &&
          !isMilitaryServing(p.militaryStatus)
      )
      .reduce((s, p) => {
        const ann =
          p.contract.currency === 'USD'
            ? (p.contract.annualSalary * 1350) / 100_000_000
            : p.contract.annualSalary ?? 0;
        return s + ann;
      }, 0);
    const coachAnnualKrw = (next.coaches[next.playerTeamId] ?? []).reduce(
      (s, c) => s + (c.annualSalaryBillion ?? 0),
      0
    );
    const annualDeadMoney = (next.finances.deadMoneyEntries ?? [])
      .filter((d) => d.teamId === next.playerTeamId && d.remainingSeasons > 0)
      .reduce((s, d) => s + d.annualObligationBillion, 0);
    // 연간 급여 분할 지급: 일정 시리즈 수(48시리즈=8회, 54시리즈=9회)에 맞춰 정확히 100% 분할 정산 (연봉 이중지급 차단)
    const payrollInstallmentsPerSeason = Math.max(8, Math.floor((next.schedule?.length || 48) / 6));
    payrollCostBillion = Number(
      Math.max(2.8, (activePlayersAnnualKrw + coachAnnualKrw) / payrollInstallmentsPerSeason).toFixed(3)
    );
    deadMoneyInstallmentBillion = Number((annualDeadMoney / payrollInstallmentsPerSeason).toFixed(3));
  }

  // #4: Degrade stadium / academy / medical / marketing facility condition over time
  degradeFacilitiesPerSeries(next, seriesFraction);

  // Evaluate performance incentive bonuses for ALL 10 clubs (#28 · 계약 조항과 실제 지급 기준 완전 동기화)
  let incentiveCostBillion = 0;
  for (const p of Object.values(next.players)) {
    if (p.rosterTier !== '1군' && p.rosterTier !== '2군') continue;
    if (!p.contract.incentiveBonusBillion || p.contract.incentivePaid) continue;
    const targetText = p.contract.incentiveTarget ?? '';
    let achieved = false;
    if (p.contract.incentiveConditionCode) {
      achieved = verifyPlayerIncentiveConditionAchieved(p, p.contract.incentiveConditionCode);
    } else if (p.role === '타자' || p.isTwoWay) {
      const b = getPlayerSeasonBatterStats(p);
      if (b) {
        if (targetText.includes('400타석') || targetText.includes('OPS 0.800')) {
          const pa = b.PA ?? 0;
          const ops = calcOPS(b);
          if (pa >= 400 || (pa >= 150 && ops !== null && ops >= 0.8)) achieved = true;
        } else if ((b.HR ?? 0) >= 20 || (b.RBI ?? 0) >= 80 || (b.H ?? 0) >= 120) {
          achieved = true;
        }
      }
    }
    if (!achieved && !p.contract.incentiveConditionCode && (p.role === '투수' || p.isTwoWay)) {
      const ps = getPlayerSeasonPitcherStats(p);
      if (ps) {
        if (targetText.includes('130이닝') || targetText.includes('10승')) {
          if ((ps.outs ?? 0) >= 390 || (ps.W ?? 0) >= 10) achieved = true;
        } else if (targetText.includes('50경기') || targetText.includes('15홀드')) {
          if ((ps.G ?? 0) >= 50 || (ps.SV ?? 0) + (ps.HLD ?? 0) >= 15) achieved = true;
        } else if ((ps.W ?? 0) >= 10 || (ps.SV ?? 0) + (ps.HLD ?? 0) >= 15 || (ps.outs ?? 0) >= 450) {
          achieved = true;
        }
      }
    }
    if (achieved) {
      p.contract.incentivePaid = true;
      p.contract.optionBonusPaidBillion = Number(
        ((p.contract.optionBonusPaidBillion ?? 0) + p.contract.incentiveBonusBillion).toFixed(3)
      );
      p.morale = '만족';
      if (p.teamId === next.playerTeamId) {
        incentiveCostBillion = Number((incentiveCostBillion + p.contract.incentiveBonusBillion).toFixed(3));
      } else {
        adjustAiClubFinancesInPlace(next, p.teamId, -p.contract.incentiveBonusBillion);
      }
    }
  }

  // 프랜차이즈 스타 기념상품 매출 정산 (인기도 · 팬 수요 연동 · 상단에서 원가 포함 산출)
  const totalSeriesRevWithFranchise = Number((seriesTotalBillion + franchiseMerchDelta).toFixed(3));
  const totalSeriesExpense = Number(
    (
      seriesOperatingCost +
      roundedStadiumOpDelta +
      merchCogsBillion +
      travelCostBillion +
      payrollCostBillion +
      deadMoneyInstallmentBillion +
      incentiveCostBillion
    ).toFixed(3)
  );
  const seriesNetBillion = Number((totalSeriesRevWithFranchise - totalSeriesExpense).toFixed(3));

  next.finances.ticketRevenueBillion = Number(
    ((next.finances.ticketRevenueBillion ?? 0) + roundedTicket + roundedStadiumAncillary).toFixed(3)
  );
  next.finances.uniformRevenueBillion = Number(
    ((next.finances.uniformRevenueBillion ?? 0) + roundedUniform + franchiseMerchDelta).toFixed(3)
  );
  next.finances.franchiseMerchRevenueBillion = Number(
    ((next.finances.franchiseMerchRevenueBillion ?? 0) + franchiseMerchDelta).toFixed(3)
  );
  next.finances.sponsorRevenueBillion = Number(
    ((next.finances.sponsorRevenueBillion ?? 0) + seriesSponsorBillion).toFixed(3)
  );
  next.finances.seasonRevenueBillion = Number(
    (next.finances.seasonRevenueBillion + totalSeriesRevWithFranchise).toFixed(3)
  );
  const totalSeriesOperatingCost = Number((seriesOperatingCost + roundedStadiumOpDelta).toFixed(3));
  next.finances.operatingExpenseBillion = Number(
    ((next.finances.operatingExpenseBillion ?? 0) + totalSeriesOperatingCost).toFixed(3)
  );
  next.finances.merchCogsBillion = Number(
    ((next.finances.merchCogsBillion ?? 0) + merchCogsBillion).toFixed(3)
  );
  next.finances.travelExpenseBillion = Number(
    ((next.finances.travelExpenseBillion ?? 0) + travelCostBillion).toFixed(3)
  );
  next.finances.payrollPaidBillion = Number(
    ((next.finances.payrollPaidBillion ?? 0) + payrollCostBillion).toFixed(3)
  );
  next.finances.deadMoneyPaidBillion = Number(
    ((next.finances.deadMoneyPaidBillion ?? 0) + deadMoneyInstallmentBillion).toFixed(3)
  );
  next.finances.incentivePaidBillion = Number(
    ((next.finances.incentivePaidBillion ?? 0) + incentiveCostBillion).toFixed(3)
  );
  next.finances.optionBonusPaidBillion = Number(
    ((next.finances.optionBonusPaidBillion ?? 0) + incentiveCostBillion).toFixed(3)
  );
  next.finances.seasonExpenseBillion = Number(
    (next.finances.seasonExpenseBillion + totalSeriesExpense).toFixed(3)
  );
  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number(
      (next.finances.cashBalanceBillion + seriesNetBillion).toFixed(2)
    );
    if (next.finances.cashBalanceBillion < 0) {
      next.finances.cumulativeDeficitBillion = Number(
        Math.abs(next.finances.cashBalanceBillion).toFixed(2)
      );
      next.finances.spendingFrozenReason = `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
    } else {
      next.finances.spendingFrozenReason = null;
      autoSettleUnpaidObligationsInPlace(next, { dateIso: seriesDate });
    }
  }
  updateClubFinancesForSeriesInPlace(
    next,
    allNewGames,
    seriesFraction,
    completedWholeSeries,
    stadiumSettlementByGameId
  );
  if (seriesDate) {
    next.currentDate = seriesDate;
    syncAllAgesToDateInPlace(next, seriesDate);
    advanceStadiumSystemOnDateInPlace(next, seriesDate, rng);
  }
  enforceOvrPotInvariantInPlace(next.players);

  // 현재 진행/종료된 시리즈의 누적 경기 목록 (1경기씩 진행해 시리즈를 마친 경우에도 전체 시리즈 승/패/스윕을 정확히 집계)
  const seriesEndPlayedRound = series.startRound + Math.max(0, series.completedRounds - 1);
  const seriesGamesSoFar = next.gamesLedger.filter(
    (g) =>
      !g.isPostseason &&
      g.round >= series.startRound &&
      g.round <= seriesEndPlayedRound &&
      (g.awayTeam === next.playerTeamId || g.homeTeam === next.playerTeamId)
  );
  const totalSeriesWins = seriesGamesSoFar.filter((g) => g.winner === next.playerTeamId).length;
  const totalSeriesLosses = seriesGamesSoFar.filter((g) => g.loser === next.playerTeamId).length;

  const seriesRivalryProfile = opponentTeam
    ? getRivalryEffectProfile(next, next.playerTeamId, opponentTeam)
    : null;
  if (completedWholeSeries && opponentTeam && seriesRivalryProfile) {
    if (totalSeriesWins === 3) {
      escalateRivalryOnSeriesSweep(next, next.playerTeamId, opponentTeam, next.playerTeamId, seriesDate);
    } else if (totalSeriesLosses === 3) {
      escalateRivalryOnSeriesSweep(next, next.playerTeamId, opponentTeam, opponentTeam, seriesDate);
    }
  }

  const financialSummary: SeriesFinancialSummary = {
    ticketBillion: Number((roundedTicket + roundedStadiumAncillary).toFixed(3)),
    uniformBillion: Number((roundedUniform + franchiseMerchDelta).toFixed(3)),
    merchCogsBillion,
    sponsorBillion: seriesSponsorBillion,
    attendanceBonusBillion,
    operatingCostBillion: totalSeriesOperatingCost,
    travelCostBillion,
    payrollCostBillion,
    incentiveCostBillion,
    totalBillion: totalSeriesRevWithFranchise,
    netBillion: seriesNetBillion,
    totalSpectators: seriesSpectators,
    homeSpectators: seriesHomeSpectators,
    awaySpectators: seriesAwaySpectators,
    isAwaySeries: seriesHomeGames === 0 && seriesAwaySpectators > 0,
    selloutCount: seriesSellouts,
    uniformUnitsSold: seriesUniformUnits,
    rivalryName: seriesRivalryProfile?.rivalry.name,
    rivalryAttendanceBoostPct: seriesRivalryProfile
      ? Math.round((seriesRivalryProfile.attendanceMult - 1) * 100)
      : undefined,
    rivalryMerchBoostPct: seriesRivalryProfile
      ? Math.round((seriesRivalryProfile.merchMult - 1) * 100)
      : undefined,
  };

  // 월별 고교·대학 전국대회, MLB 30개 구단 해외 스카우팅, 해외파 성적·승격·이적 자동 경량 산출 (월 1회 가드)
  processMonthlyAmateurAndOverseasInPlace(next, rng, seriesDate);

  const fullSeriesRainouts = seriesGamesSoFar.filter((g) => g.isRainoutRescheduled).length;
  const seriesFeedbackGames =
    completedWholeSeries && seriesGamesSoFar.length >= playerTeamGames.length
      ? seriesGamesSoFar
      : playerTeamGames;

  // Coach feedback + real-time slump swap reports + club events/news/complaints
  const { feedback, reports } = generatePostSeriesCoachFeedbackAndReports(
    next,
    seriesFeedbackGames,
    completedWholeSeries ? fullSeriesRainouts : rainoutCountInSeries,
    {
      seriesLength,
      isSeriesComplete: completedWholeSeries,
      seriesGamesSoFar,
    }
  );
  processSeriesEventsAndComplaints(
    next,
    rng,
    seriesDate,
    completedWholeSeries ? seriesFeedbackGames : playerTeamGames
  );
  // 주 1회(최소 6경기 또는 7일 경과 시) 사용자·AI 10개 구단 전체 선수 불만도(0~100) 자동 평가
  evaluateLeagueWeeklyDissatisfactionInPlace(next, rng, seriesDate);
  if (completedWholeSeries) {
    ensureDeepFranchiseState(next);
    maybeTriggerDeepFrontOfficeEvent(next, rng, seriesDate);
  }

  // KBO 트레이드 마감 7일 전·3일 전·당일 알림 및 8월 1일 미체결 제안 자동 취소 (1경기 진행 시에도 누락 방지)
  processTradeWindowLifecycleInPlace(next, seriesDate);

  // 선발 경쟁 · 불펜 6개 보직 변동 · 야수 주전 경쟁/승격 · 출전 기회 불만 연동 (전 10개 구단 동일 적용)
  if (completedWholeSeries || next.gamesPlayed % 6 === 0) {
    evaluatePitcherCompetitionAndRolesInPlace(next, seriesDate);
    evaluateBatterCompetitionAndMoraleInPlace(next, seriesDate);
  }

  // KBO 웨이버 7일 심사(성적 역순 우선권 · 이적료 300만 원 · 기존 계약 승계 · 미영입 자유계약 · 독립리그/은퇴)
  processWaiverLifecycleInPlace(next, seriesDate, rng, {
    extraRetiredByTeam: (tid) => getTeamRetiredNumbers(next, tid),
  });

  // #7 해외연수 복귀, #5 국가대표 자동 차출, #3 감독 경질 + #10 타 9개 구단 단장 자율 운영, #11 검증 시리즈 속보
  // + #2 타구단 소식 & MLB 진출 선수 근황 + #6 KBO 통산 기록 실시간 갱신
  processOverseasTrainingReturns(next, rng, seriesDate);
  checkAndAutoRunNationalTeamEvents(next, rng);
  if (completedWholeSeries) {
    syncManagerTenuresInPlace(next);
    processLeagueManagerFiringsAndOtherClubGms(next, rng, seriesDate);
    processInSeasonAiClubTradesInPlace(next, seriesDate);
    syncManagerTenuresInPlace(next);
    simulateMlbExportsAndOtherClubNews(next, rng, seriesDate, allNewGames);
    refreshIncomingTradeOffers(next, rng, seriesDate);
    generateVerifiedSeriesRecapNews(next, seriesFeedbackGames, seriesDate);
  }
  checkCareerMilestonesAndRecords(next, seriesDate);

  // 시즌 초반 미계약 FA 잔여 시 전 구단 자동 입찰·계약 1라운드 자동 진행 (사용자 구단 최종 승인 보호)
  if (next.gamesPlayed <= 45 && next.lastAutoFaDate !== seriesDate) {
    const hasOpenFreeAgents = Object.values(next.players).some(
      (p) => (p.rosterTier === 'FA' || p.contract.status === 'FA') && p.signedAsFaSeason !== next.season
    );
    if (hasOpenFreeAgents) {
      advanceFaCompetitionRoundInPlace(next, seriesDate);
      next.lastAutoFaDate = seriesDate;
    }
  }

  // 경기 후 콜업·영입·외국인 교체로 출장 정원을 넘긴 구단은 다음 경기 전에 초과분만 정리
  for (const tid of activeTeamsNow) normalizeGameDayActiveInPlace(next, tid, { dateIso: seriesDate });

  const seriesRec = `${winsInSeries}승 ${lossesInSeries}패${drawsInSeries > 0 ? ` ${drawsInSeries}무` : ''}`;
  const fullSeriesWins = seriesGamesSoFar.filter((g) => g.winner === next.playerTeamId).length;
  const fullSeriesLosses = seriesGamesSoFar.filter((g) => g.loser === next.playerTeamId).length;
  const fullSeriesDraws = seriesGamesSoFar.filter((g) => g.isDraw).length;
  const fullSeriesRec = `${fullSeriesWins}승 ${fullSeriesLosses}패${fullSeriesDraws > 0 ? ` ${fullSeriesDraws}무` : ''}`;
  const isSplitCompletedSeries = completedWholeSeries && seriesGamesSoFar.length > playerTeamGames.length;
  const isUserByeSeries = playerTeamGames.length === 0;
  const oppLabel = opponentTeam ? KBO_TEAMS[opponentTeam]?.shortName ?? opponentTeam : '리그';
  const modeLabel = isUserByeSeries
    ? '순환 휴식 시리즈 · 타 구단 경기 완료'
    : gamesToRunNow === 1
    ? `${oppLabel}전 ${series.completedRounds}차전 종료`
    : `${oppLabel} ${gamesToRunNow}연전 종료`;
  const titleRecordChunk = isUserByeSeries
    ? `시즌 ${playerStandings?.wins ?? 0}승 ${playerStandings?.losses ?? 0}패`
    : isSplitCompletedSeries
    ? `시리즈 ${fullSeriesRec} · 시즌 ${playerStandings?.wins ?? 0}승 ${playerStandings?.losses ?? 0}패`
    : `${seriesRec} · 시즌 ${playerStandings?.wins ?? 0}승 ${playerStandings?.losses ?? 0}패`;
  next.lastSeriesReport = {
    id: `report-s${series.seriesIndex}-g${series.completedRounds}`,
    title: `${modeLabel} (${titleRecordChunk})`,
    isPostseason: false,
    playerTeamGames,
    allGamesInWindow: allNewGames,
    newInjuries,
    newGrowths,
    financialSummary,
    seriesFeedback: feedback,
    coachReports: reports,
    createdAt: new Date().toISOString(),
  };

  // Transition to POSTSEASON readiness when all scheduled regular games (or all active teams' full season) are completed
  const regStandingsNow = computeStandings(next.gamesLedger, activeTeamsNow);
  const allTeamsCompletedRegular =
    regStandingsNow.length >= activeTeamsNow.length &&
    regStandingsNow.every((r) => r.games >= next.totalRegularGames);
  if (next.currentSeriesIndex >= next.schedule.length || allTeamsCompletedRegular) {
    // Clear any remaining national team duty and force-complete remaining overseas training before postseason
    next.activeNationalTeamDuty = null;
    for (const pl of Object.values(next.players)) {
      pl.nationalTeamDuty = null;
    }
    processOverseasTrainingReturns(next, rng, seriesDate, true);
    const finalStandings = computeStandings(next.gamesLedger, activeTeamsNow);
    const top5 = finalStandings.slice(0, 5).map((r) => r.teamId);
    if (next.expansion && top5.includes('신생')) {
      const expRank = finalStandings.findIndex((r) => r.teamId === '신생') + 1;
      recordExpansionMilestoneInPlace(
        next,
        'FIRST_POSTSEASON',
        '창단 첫 포스트시즌 진출',
        `${next.expansion.profile.name}이(가) 정규시즌 ${expRank}위로 구단 역사상 첫 가을야구에 진출했습니다.`,
        seriesDate
      );
      if (expRank === 1) {
        recordExpansionMilestoneInPlace(
          next,
          'FIRST_KS_APPEARANCE',
          '창단 첫 한국시리즈 진출',
          `정규시즌 1위로 구단 역사상 첫 한국시리즈에 직행했습니다.`,
          seriesDate
        );
      }
    }
    // Lock reverse standings draft order for next season (#36)
    next.nextSeasonDraftOrder = computeReverseDraftOrder(next);
    if (finalStandings[0]?.teamId === next.playerTeamId) {
      unlockTrophy(next, {
        title: `${next.season} 정규시즌 페넌트레이스 1위`,
        category: '우승',
        description: `정규시즌 ${finalStandings[0].wins}승 ${finalStandings[0].losses}패로 한국시리즈 직행`,
        earnedDate: seriesDate,
      });
    }
    // 정규시즌 종료 시점: 당해 연도(2027, 2028, 2029...) 전 선수 KBO 1군 공식 성적을 연도별 기록에 자동 보존
    archiveCareerSeasonStatsToHistoricalInPlace(next, next.season);
    next.phase = 'POSTSEASON';
    announceExpiringCoachesInPlace(next, seriesDate);
    next.postseason = {
      active: true,
      currentRound: 'WILDCARD',
      standingsSeed: top5,
      seriesHistory: [],
      currentSeries: {
        round: 'WILDCARD',
        label: '와일드카드 결정전 (4위 vs 5위)',
        higherSeedTeam: top5[3],
        lowerSeedTeam: top5[4],
        higherSeedRank: 4,
        lowerSeedRank: 5,
        higherWins: 0,
        lowerWins: 0,
        winsRequiredHigher: 1, // 4위 1승 또는 무승부 시 진출
        winsRequiredLower: 2,  // 5위 2승 필요
        games: [],
        winnerTeam: null,
      },
      champion: null,
    };
  }

  // 5연승 / 5연패 시 언론 인터뷰 이벤트 발생 (경기 결과·능력치 조작 없음)
  {
    const myGames = next.gamesLedger
      .filter((g) => g.round <= 144 && (g.homeTeam === next.playerTeamId || g.awayTeam === next.playerTeamId))
      .slice(-8);
    let winStreak = 0;
    let loseStreak = 0;
    for (let gi = myGames.length - 1; gi >= 0; gi -= 1) {
      const g = myGames[gi];
      const isHome = g.homeTeam === next.playerTeamId;
      const myR = isHome ? g.homeRuns : g.awayRuns;
      const oppR = isHome ? g.awayRuns : g.homeRuns;
      if (myR > oppR) {
        if (loseStreak > 0) break;
        winStreak += 1;
      } else if (myR < oppR) {
        if (winStreak > 0) break;
        loseStreak += 1;
      } else {
        break;
      }
    }
    if (winStreak >= 5) {
      queueMediaInterviewInPlace(next, 'WIN_STREAK', { streakCount: winStreak });
    } else if (loseStreak >= 5) {
      queueMediaInterviewInPlace(next, 'LOSE_STREAK', { streakCount: loseStreak });
    }
  }

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();

  return { nextCareer: next, backupSnapshot };
}

/**
 * Simulates strictly ONE regular-season 3-game series (or remaining games of current series) across all 10 teams.
 */
export function simulateNextRegularSeries(
  career: CareerSave,
  options?: { lockedPlan?: LockedGameLineupPlan }
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  const curSeries = career.schedule[career.currentSeriesIndex];
  const seriesLen = Math.max(1, curSeries?.dates.length ?? 3);
  return simulateRegularGames(career, seriesLen, options);
}

/**
 * #7: Simulates strictly ONE regular-season game (1 round across all 10 teams).
 */
export function simulateNextRegularGame(
  career: CareerSave,
  options?: { lockedPlan?: LockedGameLineupPlan }
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  return simulateRegularGames(career, 1, options);
}

/**
 * Simulates strictly ONE postseason game per user click (v4.60.17).
 */
export function simulateNextPostseasonGame(
  career: CareerSave,
  options?: { lockedPlan?: LockedGameLineupPlan }
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (career.phase !== 'POSTSEASON' || !career.postseason.currentSeries) {
    throw new Error('진행 가능한 포스트시즌 경기가 없습니다.');
  }

  const backupSnapshot = career;
  const next = cloneCareer(career);
  const rng = new SeededRng(next.rngState);
  const ps = next.postseason;
  const series = ps.currentSeries!;

  const gameNumber = series.games.length + 1;
  const psGames = next.gamesLedger.filter((g) => g.isPostseason);
  const psGamesCount = psGames.length;
  const roundNum = 1000 + psGamesCount + 1;
  const lastPsDate = psGames.length > 0 ? psGames[psGames.length - 1].date : null;
  const lastRegDate = [...next.gamesLedger]
    .filter((g) => !g.isPostseason && g.date)
    .map((g) => g.date)
    .sort()
    .pop();
  const defaultPsDate = addDaysIso(`${next.season}-10-05`, psGamesCount);
  const floorPsDate = lastPsDate
    ? addDaysIso(lastPsDate, 1)
    : lastRegDate
      ? addDaysIso(lastRegDate, 2)
      : `${next.season}-10-05`;
  let dateStr = defaultPsDate > floorPsDate ? defaultPsDate : floorPsDate;
  if (next.currentDate && next.currentDate > dateStr) {
    dateStr = next.currentDate;
  }
  next.currentDate = dateStr;
  syncAllAgesToDateInPlace(next, dateStr);

  // Home/away assignment by series format
  let homeTeam = series.higherSeedTeam;
  let awayTeam = series.lowerSeedTeam;
  if (series.round === 'SEMI_PO' || series.round === 'PO') {
    // 2-2-1 format
    if (gameNumber === 3 || gameNumber === 4) {
      homeTeam = series.lowerSeedTeam;
      awayTeam = series.higherSeedTeam;
    }
  } else if (series.round === 'KOREAN_SERIES') {
    // 2-3-2 format
    if (gameNumber >= 3 && gameNumber <= 5) {
      homeTeam = series.lowerSeedTeam;
      awayTeam = series.higherSeedTeam;
    }
  }

  const prevRefDate = lastPsDate ?? lastRegDate;
  const elapsedPsDays = Math.min(3, Math.max(1, diffIsoCalendarDaysLocal(prevRefDate ?? undefined, dateStr) ?? 1));
  const psPlayingTeams = new Set<TeamId>([awayTeam, homeTeam]);
  for (let d = 0; d < elapsedPsDays; d += 1) {
    const stepDate = d === elapsedPsDays - 1 ? dateStr : addDaysIso(dateStr, -(elapsedPsDays - 1 - d));
    // 직전 경기일과 간격이 2일 이상(예: 정규시즌 종료→와일드카드, 시리즈 간 휴식일)이면 대기 구단만 추가 휴식 반영
    const skipPlaying = d < elapsedPsDays - 1 ? undefined : undefined;
    advanceDailyRecoveryAndInjuries(next, skipPlaying, {
      playingTeamIds: d < elapsedPsDays - 1 ? new Set<TeamId>() : psPlayingTeams,
      dateStr: stepDate,
      isPostseasonDay: true,
    });
  }

  // AI 가을야구 진출 구단도 시리즈 진입 시 30인 출장자 명단 + 4선발 체제로 자동 전환
  ensureAiPostseason30InPlace(next, series.round, awayTeam);
  ensureAiPostseason30InPlace(next, series.round, homeTeam);

  const res = simulateSingleGame(next, rng, {
    round: roundNum,
    date: dateStr,
    awayTeam,
    homeTeam,
    isPostseason: true,
    postseasonRound: series.round,
    lockedPlan: options?.lockedPlan,
  });

  next.gamesLedger.push(res.game);
  series.games.push(res.game);
  if (res.newInjuries.length > 0) {
    next.injuryLogs.push(...res.newInjuries);
    if (next.injuryLogs.length > 200) {
      next.injuryLogs = next.injuryLogs.slice(-200);
    }
  }

  if (res.game.winner === series.higherSeedTeam) {
    series.higherWins += 1;
  } else if (res.game.winner === series.lowerSeedTeam) {
    series.lowerWins += 1;
  } else if (res.game.isDraw && series.round === 'WILDCARD') {
    // KBO 규약상 와일드카드 결정전(4위 vs 5위)은 무승부 시 상위 시드(4위)가 즉시 진출
    series.winnerTeam = series.higherSeedTeam;
  }

  // Check series winner
  if (!series.winnerTeam) {
    if (series.higherWins >= series.winsRequiredHigher) {
      series.winnerTeam = series.higherSeedTeam;
    } else if (series.lowerWins >= series.winsRequiredLower) {
      series.winnerTeam = series.lowerSeedTeam;
    }
  }

  // 포스트시즌 모든 경기의 구장 관중·역사·재정 1회 정산 (비사용자 경기도 구장 역사 보존)
  ensureStadiumSystemInPlace(next);
  const psDynAtt = computeDynamicGameAttendance(next, {
    homeTeam,
    awayTeam,
    date: dateStr,
    round: roundNum,
    isPostseason: true,
    postseasonRound: series.round,
    weather: res.game.weather,
    rng,
  });
  res.game.attendance = psDynAtt.spectators;
  res.game.isSellout = psDynAtt.isSellout;
  res.game.stadiumId = psDynAtt.stadiumId;
  res.game.stadiumName = psDynAtt.stadiumName;

  const psBoxBatters = [
    ...(res.game.boxscore?.homeBatters ?? []),
    ...(res.game.boxscore?.awayBatters ?? []),
  ];
  const psStadiumSettle = settleStadiumGameAttendanceAndFinanceInPlace(next, {
    game: res.game,
    dayContext: psDynAtt.dayContext,
    effectiveCapacity: psDynAtt.effectiveCapacity,
    maxCapacity: psDynAtt.maxCapacity,
    isSellout: psDynAtt.isSellout,
    firstHitPlayerName: psBoxBatters.find((b) => b.H > 0)?.name,
    firstHrPlayerName: psBoxBatters.find((b) => b.HR > 0)?.name,
  });
  advanceStadiumSystemOnDateInPlace(next, dateStr, rng);

  let psFinancialSummary: SeriesFinancialSummary | undefined;
  if (homeTeam === next.playerTeamId || awayTeam === next.playerTeamId) {
    const inv = next.finances.investments ?? DEFAULT_INVESTMENTS;
    const stadiumMult = 1 + (inv.stadiumLevel - 1) * 0.1;
    const marketingMult = 1 + (inv.marketingLevel - 1) * 0.18;
    const activeSponsor =
      next.finances.sponsor &&
      next.finances.sponsor.status !== '만료' &&
      (next.finances.sponsor.yearsRemaining ?? 1) > 0
        ? next.finances.sponsor
        : null;
    const sponsorMerchMult = 1 + (activeSponsor?.merchBoostPct ?? 0) / 100;
    const myTeamInfo = KBO_TEAMS[next.playerTeamId];

    const psSpectators = psDynAtt.spectators;
    const isUserPsHome = homeTeam === next.playerTeamId;
    const psTicket = isUserPsHome
      ? Number(
          Math.max(
            (psSpectators * 22000 * stadiumMult) / 100_000_000,
            psStadiumSettle.clubTicketShareBillion * stadiumMult
          ).toFixed(3)
        )
      : Number(((psSpectators * 25000 * 0.35) / 100_000_000).toFixed(3));
    const psUnits = Math.round(
      (1400 + next.teams[next.playerTeamId].popularity * 15) *
        (myTeamInfo.ticketDemandMultiplier ?? 1.0) *
        (homeTeam === next.playerTeamId ? 1.6 : 0.9) *
        marketingMult *
        sponsorMerchMult
    );
    const psUniform = Number(((psUnits * 145000) / 100_000_000).toFixed(3));
    const psAttBonus =
      activeSponsor && homeTeam === next.playerTeamId
        ? Number(((activeSponsor.attendanceBonusBillion ?? 0) * 0.5).toFixed(3))
        : 0;
    const psSponsor = activeSponsor
      ? Number(
          (
            activeSponsor.perSeriesBonusBillion * 0.4 +
            psAttBonus +
            (res.game.winner === next.playerTeamId ? activeSponsor.winBonusBillion * 1.5 : 0)
          ).toFixed(3)
        )
      : 0;
    const psAncillary = isUserPsHome ? psStadiumSettle.clubAncillaryRevenueBillion : 0;
    const psTotal = Number((psTicket + psUniform + psSponsor + psAncillary).toFixed(3));
    const psOpCost = Number(
      (myTeamInfo.operatingCostPerSeriesBillion / 3 + (isUserPsHome ? psStadiumSettle.gameOperatingCostBillion : 0)).toFixed(3)
    );
    const psNet = Number((psTotal - psOpCost).toFixed(3));

    next.finances.ticketRevenueBillion = Number(
      ((next.finances.ticketRevenueBillion ?? 0) + psTicket).toFixed(3)
    );
    next.finances.uniformRevenueBillion = Number(
      ((next.finances.uniformRevenueBillion ?? 0) + psUniform).toFixed(3)
    );
    next.finances.sponsorRevenueBillion = Number(
      ((next.finances.sponsorRevenueBillion ?? 0) + psSponsor).toFixed(3)
    );
    next.finances.seasonRevenueBillion = Number(
      (next.finances.seasonRevenueBillion + psTotal).toFixed(3)
    );
    next.finances.operatingExpenseBillion = Number(
      ((next.finances.operatingExpenseBillion ?? 0) + psOpCost).toFixed(3)
    );
    next.finances.seasonExpenseBillion = Number(
      (next.finances.seasonExpenseBillion + psOpCost).toFixed(3)
    );
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number(
        (next.finances.cashBalanceBillion + psNet).toFixed(2)
      );
    }

    psFinancialSummary = {
      ticketBillion: psTicket,
      uniformBillion: psUniform,
      sponsorBillion: psSponsor,
      attendanceBonusBillion: psAttBonus,
      operatingCostBillion: psOpCost,
      totalBillion: psTotal,
      netBillion: psNet,
      totalSpectators: psSpectators,
      homeSpectators: isUserPsHome ? psSpectators : 0,
      awaySpectators: isUserPsHome ? 0 : psSpectators,
      isAwaySeries: !isUserPsHome,
      selloutCount: psDynAtt.isSellout ? 1 : 0,
      uniformUnitsSold: psUnits,
    };
  }

  next.lastSeriesReport = {
    id: `report-ps-${series.round}-g${gameNumber}`,
    title: `${series.label} ${gameNumber}차전 (${awayTeam} ${res.game.awayRuns}:${res.game.homeRuns} ${homeTeam})`,
    isPostseason: true,
    playerTeamGames: [res.game],
    allGamesInWindow: [res.game],
    newInjuries: res.newInjuries,
    newGrowths: [],
    financialSummary: psFinancialSummary,
    createdAt: new Date().toISOString(),
  };

  if (series.winnerTeam) {
    const winner = series.winnerTeam;
    const winnerRank =
      winner === series.higherSeedTeam ? series.higherSeedRank : series.lowerSeedRank;
    ps.seriesHistory.push({ ...series });

    const seeds = ps.standingsSeed;
    if (series.round === 'WILDCARD') {
      ps.currentRound = 'SEMI_PO';
      ps.currentSeries = {
        round: 'SEMI_PO',
        label: '준플레이오프 (5전 3선승)',
        higherSeedTeam: seeds[2],
        lowerSeedTeam: winner,
        higherSeedRank: 3,
        lowerSeedRank: winnerRank,
        higherWins: 0,
        lowerWins: 0,
        winsRequiredHigher: 3,
        winsRequiredLower: 3,
        games: [],
        winnerTeam: null,
      };
    } else if (series.round === 'SEMI_PO') {
      ps.currentRound = 'PO';
      ps.currentSeries = {
        round: 'PO',
        label: '플레이오프 (5전 3선승)',
        higherSeedTeam: seeds[1],
        lowerSeedTeam: winner,
        higherSeedRank: 2,
        lowerSeedRank: winnerRank,
        higherWins: 0,
        lowerWins: 0,
        winsRequiredHigher: 3,
        winsRequiredLower: 3,
        games: [],
        winnerTeam: null,
      };
    } else if (series.round === 'PO') {
      ps.currentRound = 'KOREAN_SERIES';
      ps.currentSeries = {
        round: 'KOREAN_SERIES',
        label: '한국시리즈 (7전 4선승)',
        higherSeedTeam: seeds[0],
        lowerSeedTeam: winner,
        higherSeedRank: 1,
        lowerSeedRank: winnerRank,
        higherWins: 0,
        lowerWins: 0,
        winsRequiredHigher: 4,
        winsRequiredLower: 4,
        games: [],
        winnerTeam: null,
      };
    } else if (series.round === 'KOREAN_SERIES') {
      ps.currentRound = 'FINISHED';
      ps.champion = winner;
      ps.currentSeries = null;
      recordStadiumChampionshipWonInPlace(next, res.game.stadiumId, winner, next.season);
      archiveCareerSeasonStatsToHistoricalInPlace(next, next.season);
      next.phase = 'OFFSEASON';
      // 시즌 종료(오프시즌 진입) 시 9월 신인 드래프트 지명 선수 전 구단 정식 합류
      joinPendingDraftedRookiesInPlace(next, {
        dateStr,
        targetJoinSeason: next.season + 1,
      });
      // 드래프트 당시 나이로 대기하던 신인을 합류 시점 만 나이로 동기화 (저장·불러오기 후 나이가 달라지던 문제 방지)
      syncAllAgesToDateInPlace(next, dateStr);

      const runnerUp =
        winner === series.higherSeedTeam ? series.lowerSeedTeam : series.higherSeedTeam;
      const winCount =
        winner === series.higherSeedTeam ? series.higherWins : series.lowerWins;
      const loseCount =
        winner === series.higherSeedTeam ? series.lowerWins : series.higherWins;

      // Compute Korean Series MVP from winning team's KS boxscores
      const batScore = new Map<
        string,
        { name: string; score: number; AB: number; H: number; HR: number; RBI: number }
      >();
      const pitScore = new Map<
        string,
        { name: string; score: number; W: number; SV: number; outs: number; ER: number; SO: number }
      >();

      for (const gm of series.games) {
        if (!gm.boxscore) continue;
        const winBats = gm.homeTeam === winner ? gm.boxscore.homeBatters : gm.boxscore.awayBatters;
        const winPits = gm.homeTeam === winner ? gm.boxscore.homePitchers : gm.boxscore.awayPitchers;
        for (const b of winBats) {
          const cur = batScore.get(b.playerId) ?? {
            name: b.name,
            score: 0,
            AB: 0,
            H: 0,
            HR: 0,
            RBI: 0,
          };
          cur.AB += b.AB;
          cur.H += b.H;
          cur.HR += b.HR;
          cur.RBI += b.RBI;
          cur.score += b.HR * 4.5 + b.RBI * 2.1 + b.H * 1.2 + b.BB * 0.4;
          batScore.set(b.playerId, cur);
        }
        for (const pt of winPits) {
          const cur = pitScore.get(pt.playerId) ?? {
            name: pt.name,
            score: 0,
            W: 0,
            SV: 0,
            outs: 0,
            ER: 0,
            SO: 0,
          };
          cur.W += pt.W;
          cur.SV += pt.SV;
          cur.outs += pt.outs;
          cur.ER += pt.ER;
          cur.SO += pt.SO;
          cur.score += pt.W * 9 + pt.SV * 5.5 + pt.outs * 0.5 - pt.ER * 2.2 + pt.SO * 0.45;
          pitScore.set(pt.playerId, cur);
        }
      }

      const allKsCandidateIds = new Set<string>([...batScore.keys(), ...pitScore.keys()]);
      const combinedCandidates = [...allKsCandidateIds]
        .map((pid) => {
          const b = batScore.get(pid);
          const pt = pitScore.get(pid);
          return {
            playerId: pid,
            name: b?.name ?? pt?.name ?? `${KBO_TEAMS[winner].shortName} 주장`,
            bat: b,
            pit: pt,
            score: (b?.score ?? 0) + (pt?.score ?? 0),
          };
        })
        .sort((a, b) => b.score - a.score);
      const bestCombined = combinedCandidates[0];

      let ksMvp = {
        category: '한국시리즈 MVP',
        playerId: '',
        playerName: `${KBO_TEAMS[winner].shortName} 주장`,
        teamId: winner,
        statSummary: '한국시리즈 우승 주역',
        votes: 76,
      };
      if (bestCombined) {
        const b = bestCombined.bat;
        const pt = bestCombined.pit;
        if (b && pt) {
          const avg = b.AB > 0 ? (b.H / b.AB).toFixed(3).replace(/^0/, '') : '.000';
          ksMvp = {
            category: '한국시리즈 MVP',
            playerId: bestCombined.playerId,
            playerName: bestCombined.name,
            teamId: winner,
            statSummary: `KS [투] ${pt.W}승${pt.SV > 0 ? ` ${pt.SV}세이브` : ''} ${formatIP(pt.outs)}이닝 ${pt.ER}자책 ${pt.SO}K / [타] 타율 ${avg} (${b.H}/${b.AB}) ${b.HR}홈런 ${b.RBI}타점`,
            votes: 84,
          };
        } else if (b) {
          const avg = b.AB > 0 ? (b.H / b.AB).toFixed(3).replace(/^0/, '') : '.000';
          ksMvp = {
            category: '한국시리즈 MVP',
            playerId: bestCombined.playerId,
            playerName: b.name,
            teamId: winner,
            statSummary: `KS 타율 ${avg} (${b.H}/${b.AB}) · ${b.HR}홈런 ${b.RBI}타점`,
            votes: 79,
          };
        } else if (pt) {
          ksMvp = {
            category: '한국시리즈 MVP',
            playerId: bestCombined.playerId,
            playerName: pt.name,
            teamId: winner,
            statSummary: `KS ${pt.W}승${pt.SV > 0 ? ` ${pt.SV}세이브` : ''} · ${formatIP(pt.outs)}이닝 ${pt.ER}자책 ${pt.SO}K`,
            votes: 81,
          };
        }
      }

      ps.ksMvp = ksMvp;

      const isUserWinner = winner === next.playerTeamId;

      const champRec: ChampionRecord = {
        season: next.season,
        championTeamId: winner,
        runnerUpTeamId: runnerUp,
        seriesScore: `${winCount}승 ${loseCount}패`,
        ksMvpName: ksMvp.playerName,
        ksMvpSummary: ksMvp.statSummary,
        rewardCashBillion: isUserWinner ? 25.0 : 0,
        date: dateStr,
      };

      next.championHistory = upsertChampionRecord(next.championHistory, champRec);

      // 우승 보상 및 포스트시즌 모기업 차등 보너스 · 예산 +10% · 특수 업적 · 중복 방지 정산 (#18)
      const rewardRec = applyKoreanSeriesChampionshipRewardsInPlace(next, winner, runnerUp, dateStr);
      const userPsReward = rewardRec?.postseasonRewards.find((r) => r.teamId === next.playerTeamId);
      const bonusCashBillion = userPsReward?.parentCompanyBonusBillion ?? (isUserWinner ? 25.0 : 0);
      const totalV = getClubTitleCount(next, winner);

      ps.championEvent = {
        season: next.season,
        championTeamId: winner,
        runnerUpTeamId: runnerUp,
        seriesScore: `${winCount}승 ${loseCount}패`,
        ksMvp,
        isPlayerChampion: isUserWinner,
        rewardCashBillion: bonusCashBillion,
        popularityBoost: 8,
        headline: isUserWinner
          ? `${next.season} KBO 한국시리즈 우승! ${KBO_TEAMS[winner].name} V${totalV} 통합 우승 달성`
          : `${next.season} KBO 한국시리즈 ${KBO_TEAMS[winner].name} V${totalV} 우승 확정`,
        details: isUserWinner
          ? [
              `모기업 특별 우승 보너스 +${bonusCashBillion.toFixed(1)}억 원 지급 · 차기 시즌 구단 운영 예산 +10% 확정`,
              `우승 반지 수여식 · 구단주 신뢰도·구단 평판·팬 충성도 대폭 상승 · FA/외국인 선호도 소폭 상승`,
              ...(rewardRec?.specialAchievements ?? []),
              `참고: 우승 핵심 선수 연봉 인상 요구 소폭 상승 및 타 구단 코치 영입 관심 발생 (샐러리캡·정원 규정 정상 준수)`,
            ]
          : [
              `${KBO_TEAMS[winner].name}이(가) ${KBO_TEAMS[runnerUp].name}을(를) ${winCount}승 ${loseCount}패로 꺾고 V${totalV} 우승을 차지했습니다.`,
              `한국시리즈 MVP: ${ksMvp.playerName} (${ksMvp.statSummary})`,
              ...(rewardRec?.specialAchievements ?? []),
              ...(userPsReward
                ? [`우리 구단 ${userPsReward.finishLabel} 모기업 특별 보너스 +${userPsReward.parentCompanyBonusBillion.toFixed(1)}억 원 지급`]
                : []),
            ],
        acknowledged: false,
      };

      next.transactionLogs.unshift({
        id: `tx-ks-champ-${next.season}`,
        date: dateStr,
        type: isUserWinner ? '재정' : '엔트리',
        teamId: winner,
        summary: `${next.season} KBO 한국시리즈 우승: ${KBO_TEAMS[winner].name} V${totalV} (${winCount}승 ${loseCount}패 vs ${KBO_TEAMS[runnerUp].shortName}) · MVP ${ksMvp.playerName}`,
        detail: isUserWinner
          ? `우승 보너스 +${bonusCashBillion.toFixed(1)}억 · 차기 시즌 운영 예산 +10% · 우승 반지 수여식 발동`
          : `KS MVP: ${ksMvp.playerName} (${ksMvp.statSummary})`,
      });

      if (isUserWinner) {
        queueMediaInterviewInPlace(next, 'CHAMPIONSHIP_TITLE', {
          detailNote: `${next.season} KPB 챔피언십 시리즈 V${totalV} 우승`,
        });
      } else if (ps.standingsSeed?.includes(next.playerTeamId)) {
        queueMediaInterviewInPlace(next, 'POSTSEASON_RESULT', {
          detailNote: `${next.season} 포스트시즌 일정 마무리`,
        });
      }
      // 임시 주장 동기화 (#15)
      for (const tid of getActiveTeamIds(next)) {
        syncActingCaptainInPlace(next, tid, false);
      }
      if (next.expansion) {
        if (winner === '신생' || runnerUp === '신생') {
          recordExpansionMilestoneInPlace(
            next,
            'FIRST_KS_APPEARANCE',
            '창단 첫 한국시리즈 진출',
            `${next.expansion.profile.name}이(가) 구단 역사상 첫 한국시리즈 무대에 올랐습니다.`,
            dateStr
          );
        }
        if (winner === '신생') {
          recordExpansionMilestoneInPlace(
            next,
            'FIRST_KS_TITLE',
            '창단 첫 한국시리즈 우승',
            `${next.expansion.profile.name}이(가) ${KBO_TEAMS[runnerUp].name}을(를) 꺾고 창단 역사상 첫 한국시리즈 정상에 올랐습니다!`,
            dateStr,
            ksMvp.playerName
          );
        }
      }

      // #26, #32, #35, #36: 한국시리즈 최종 순위 확정 직후 차기 신인 드래프트 순서 자동 갱신 (KS 우승팀 = 마지막 기본 순번)
      next.nextSeasonDraftOrder = computeReverseDraftOrder(next);
      next.offseasonStep = 'AWARDS_AND_EVAL';
      next.offseasonStep12 = 'FINAL_SETTLEMENT';
      next.completedOffseasonSteps12 = [];
      next.offseasonStep8 = 'SETTLEMENT';
      next.completedOffseasonSteps8 = [];
      next.aiOffseasonProcessedSeason = undefined;
      next.aiOffseasonLogSummary = [];
      evaluateSeasonOwnerGrade(next);
      if (isUserWinner) {
        unlockTrophy(next, {
          title: `${next.season} KBO 한국시리즈 우승`,
          category: '우승',
          description: `${KBO_TEAMS[runnerUp].name} 상대로 ${winCount}승 ${loseCount}패 우승 · MVP ${ksMvp.playerName}`,
          earnedDate: dateStr,
        });
      }
      // 한국시리즈 우승 직후 2026 KBO 공식 정규시즌 시상식 자동 집계 (시상식 화면 선행 노출 · 자동 차기시즌 금지)
      const { awards: officialAwards } = runOfficialSeasonAwardsCeremonyInPlace(next, {
        setPendingCeremony: true,
      });
      if (officialAwards.mvp && officialAwards.mvp.teamId === next.playerTeamId) {
        unlockTrophy(next, {
          title: `${next.season} 정규시즌 MVP 배출`,
          category: '개인배출',
          description: `${officialAwards.mvp.playerName} (${officialAwards.mvp.statSummary})`,
          earnedDate: `${next.season}-11-15`,
        });
      }
      if (
        officialAwards.managerOfTheYear &&
        officialAwards.managerOfTheYear.teamId === next.playerTeamId
      ) {
        unlockTrophy(next, {
          title: `${next.season} 올해의 감독상 수상`,
          category: '개인배출',
          description: `${officialAwards.managerOfTheYear.managerName} 감독 (${officialAwards.managerOfTheYear.wins}승 ${officialAwards.managerOfTheYear.losses}패 · ${officialAwards.managerOfTheYear.rank}위)`,
          earnedDate: `${next.season}-11-15`,
        });
      }
      archiveCompletedSeasonRecords(next, officialAwards);
      // 오프시즌 진입(한국시리즈 종료 다음 날) -> 1군 연차·등록일수 확정 + 스타 MLB 포스팅 요청/AI 포스팅 + 트레이드 시장 재개방 + FA 자격 만료 선수 이탈
      const ksEndDate = dateStr || `${next.season}-11-11`;
      const tradeReopenDate = notifyTradeMarketReopenedAfterKoreanSeriesInPlace(next, ksEndDate);
      finalizeCompletedSeasonRegistrationInPlace(next);
      generateEndOfSeasonPostingRequests(next);
      processOffseasonOtherClubMlbPostings(next, rng, {
        seasonKey: next.season,
        postingDate: tradeReopenDate,
      });
      // 직전 오프시즌 연도 전환으로 잔류한 faReleasedSeason(당해 시즌)이 남아 있는 기존 세이브도 자동 정화해 당해 만료 FA 정상 공시
      if (next.faReleasedSeason === next.season) {
        next.faReleasedSeason = undefined;
      }
      releaseExpiredFaPlayersToMarket(next, tradeReopenDate);
      // 한국시리즈 직후 시상식·연도 전환 전에는 트레이드 제안 팝업을 선행 발송하지 않고,
      // 차기 시즌 오프시즌 단장실 진입(enterNextSeasonOffseason) 시점에 정산된 로스터 기준으로 일원화해 생성한다.
    }
  }

  // 5연승 / 5연패 시 언론 인터뷰 이벤트 발생 (경기 결과·능력치 조작 없음)
  {
    const myGames = next.gamesLedger
      .filter((g) => g.round <= 144 && (g.homeTeam === next.playerTeamId || g.awayTeam === next.playerTeamId))
      .slice(-8);
    let winStreak = 0;
    let loseStreak = 0;
    for (let gi = myGames.length - 1; gi >= 0; gi -= 1) {
      const g = myGames[gi];
      const isHome = g.homeTeam === next.playerTeamId;
      const myR = isHome ? g.homeRuns : g.awayRuns;
      const oppR = isHome ? g.awayRuns : g.homeRuns;
      if (myR > oppR) {
        if (loseStreak > 0) break;
        winStreak += 1;
      } else if (myR < oppR) {
        if (winStreak > 0) break;
        loseStreak += 1;
      } else {
        break;
      }
    }
    if (winStreak >= 5) {
      queueMediaInterviewInPlace(next, 'WIN_STREAK', { streakCount: winStreak });
    } else if (loseStreak >= 5) {
      queueMediaInterviewInPlace(next, 'LOSE_STREAK', { streakCount: loseStreak });
    }
  }

  next.rngState = rng.getState();
  next.version = bumpVersion(next.version);
  next.updatedAt = new Date().toISOString();

  return { nextCareer: next, backupSnapshot };
}
