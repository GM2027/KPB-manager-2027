import { setThreeSeasonRecord } from './overseasRecordFixture';
import { MEASURED_PITCHER_VELOCITY_OVERRIDES } from '../../data/measuredPitchData';
import { COACH_ROLES, ensureBenchCoachesInPlace, EXTENDED_COACH_ROLES } from '../../data/coachesData';
import { getTrainingCoachEffect } from '../simulator';
import { hireFaCoach, recruitOtherClubCoach } from '../transactions';
import assert from 'node:assert/strict';
import { EXTRA_REAL_SCOUT_COACH_SEEDS, REAL_FA_COACH_SEEDS, REMOVED_REAL_COACH_NAMES } from '../../data/coachesData';
import { REAL_COACH_ADDITIONS_20261213 } from '../../data/realCoachAdditions20261213';
import { processOffseasonOtherClubMlbPostings } from '../franchiseSystems';
import { isMilitaryServing } from '../militaryEngine';
import { normalizeMlbPostingLimit } from '../mlbPostingLimit';
import {
  getUnprotectedSecondaryDraftPool,
  initSecondaryDraftState,
  isSecondaryDraftProtectEligible,
  makeUserSecondaryDraftPick,
  toggleSecondaryDraftProtection,
} from '../secondaryDraftEngine';
import { evaluateMlbPostingReadiness, getClubSeasonMlbPostingRecords, submitMlbPosting } from '../transactions';
import { TEAM_IDS } from '../../data/kboTeams';
import { createPreservedHanwhaCareer } from '../../data/masterImport';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  getKboFirstTeamLimits,
  normalizeGameDayActiveInPlace,
  restoreHealedPlayerGameDayActiveInPlace,
} from '../expansionRules';
import { applyReal2027UlsanRosterInPlace, buildInitialUlsanWhalesState } from '../../data/specialFuturesRosters';
import { applyCollegeReadinessToEntryOvr, convertAmateurAbilityToProEntry } from '../ratingEvaluationEngine';
import { generate150DraftCandidates } from '../../data/draftPool';
import fs from 'node:fs';
import path from 'node:path';
import { buildPlayerTradeHistory } from '../playerTradeHistoryEngine';
import { isVirtualForeignPortraitUrl } from '../playerPortraitEngine';
import { existsSync, readdirSync } from 'node:fs';
import { getVirtualTeamPortraitPool, syncVirtualForeignTeamPortraitsInPlace } from '../../data/virtualForeignTeamPortraits';
import { markInjuryDemotedPlayerForRecallInPlace } from '../injuryRecallEngine';
import { buildRealisticPitchingPlan, normalizeBullpenRole } from '../pitchingUsageEngine';
import { diagnosePlayerDissatisfaction, getPlayerDissatisfaction } from '../dissatisfactionEngine';
import {
  buildInitialOwnerEval,
  ensureFranchiseState,
  evaluateSeasonOwnerGrade,
  revokeGmDismissalIfProtectedInPlace,
} from '../franchiseSystems';
import { createEmptyPreGameEditorStore } from '../../storage/editorStorage';
import { decideMedicalReturn } from '../deepFranchise';
import { buildDraftPickCinematicData, collectNewDraftCinematicPicks, parseDraftAmateurStats } from '../draftCinematicEngine';
import { REAL_KBO_RETIRED_NUMBERS } from '../../data/playerMetadata';
import { evaluateLegendTradeAvailability, evaluatePlayerTradeValuationDetailed } from '../franchiseStarEngine';
import {
  applyClubInvestmentPeriodicEffectsInPlace,
  renewClubInvestmentsForSeasonInPlace,
  setClubInvestmentLevel,
} from '../clubInvestmentEngine';
import { SeededRng } from '../rng';
import { VIRTUAL_ASIAN_FOREIGN_NAMES } from '../ulsanWhalesSeasonEngine';
import { getUlsanPortraitPath, ULSAN_DRAFTEE_PHOTO_IDS, ULSAN_VIRTUAL_FOREIGN_PHOTOS } from '../../data/ulsanWhalesPortraits';
import { runAiClubTradesInPlace } from '../aiClubTradeEngine';
import { getAnnualKboCapManwon } from '../salaryCapEngine';
import { processBiweeklyOverseasProgressionInPlace } from '../overseasProgressionEngine';
import { advanceAmateurAndOverseasSeasonInPlace } from '../amateurOverseasEngine';
import { USER_PROVIDED_PITCHER_VELOCITY, VERIFIED_PITCHER_VELOCITY } from '../../data/kboVerifiedVelocity';
import { settleAndAllocateSeasonBudgetsInPlace, SEASON_BUDGET_MAX_BILLION, getAiDiscretionaryBudgetBillion } from '../seasonBudgetEngine';
import { ensureClubFinancesInPlace } from '../clubFinancesEngine';
import { ensureDeepFranchiseState } from '../deepFranchise';
import {
  evaluateFaGradeAndComp,
  getFaMarketCycleSeason,
  getTeamExternalFaSigningCount,
  MAX_EXTERNAL_FA_PER_CLUB,
  syncFaCompetitionMarketInPlace,
} from '../faCompetitionEngine';
import {
  quoteForeignPlayerRenewal,
  renewForeignPlayerContract,
} from '../foreignLifecycleEngine';
import { resolvePlayerPortraitSync } from '../playerPortraitEngine';
import { simulateNextRegularGame } from '../simulator';
import { computeStandings } from '../stats';
import { cloneCareerState } from '../cloneCareerState';
import { serializeCareerInSlices } from '../../storage/careerSerializer';
import { buildRealisticGameLineupAndBench, getPlannedRestProbability } from '../batterUsageEngine';
import { AUDIT_MILITARY_SERVING, AUDIT_OFFICIAL_RECORDS } from '../../data/rosterAudit20261213Data';
import { isGarbageTime } from '../gamePlayEngine';
import { ensureSeasonDevelopmentalMarket } from '../franchiseSystems';
import { buildSeasonPositionUsage, getReliablePositionUsage, runOfficialSeasonAwardsCeremonyInPlace } from '../kboAwardsEngine';
import { computeLiveAwardRaces } from '../leagueLifeEngine';
import {
  advanceToNextSeason,
  autoCompleteRemainingDraft,
  autoRebalanceUserClubRoster,
  getKboFirstTeamRosterLimits,
  callUpPlayer,
  demotePlayer,
  executeTradeProposal,
  updateRosterPlacement,
  releaseExpiredFaPlayersToMarket,
  reorderBullpen,
  reorderLineupOrder,
  reorderStartingRotation,
  signExternalFaPlayer,
  signForeignCandidate,
} from '../transactions';
import {
  __resetStorageMemoryCacheForTests,
  exportCareerJson,
  getAutoSlotId,
  getLastSaveError,
  getManualSlotId,
  getSyncStorageUsageSnapshot,
  importCareerJson,
  listBackupsForCareer,
  listContinueOptions,
  loadCareerById,
  loadCareerWithRecovery,
  MAX_AUTO_SAVE_BACKUPS,
  restoreCareerFromBackup,
  saveAutoCareer,
  saveCareer,
  saveManualCareer,
} from '../../storage/careerStorage';
import { compressSavePayload } from '../../storage/saveCompression';
import { BatterStats, CareerSave, PitcherStats, TeamId } from '../../types/kbo';
import { sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import { purgeVirtualCoachesAndBackfillRealInPlace } from '../../data/coachesData';
import { resolveLicensedRealPlayerPhoto } from '../../data/playerPortraitRegistry';
import { processCoachDevelopmentalDecisionsInPlace } from '../developmentalEngine';
import { recordReleasedPlayerInPlace } from '../leagueLifeEngine';
import {
  applyUlsanRatingRevisionInPlace,
  resetUlsanWhalesForNewSeason,
  simulateUlsanWhalesFuturesStats,
  transferPlayerFromUlsanWhales,
} from '../specialFuturesEngine';
import { recordUlsanSeriesStatsInPlace, tryJoinReleasedPlayerToUlsanInPlace } from '../ulsanWhalesSeasonEngine';
import { getTeamRetiredNumbers } from '../franchiseSystems';
import { REAL_2027_RESERVE_ADDITIONS } from '../../data/real2027ReserveAdditions';
import { BIRTH_DATE_CORRECTIONS_BY_ID, VERIFIED_PLAYER_BIOS_BY_ID } from '../../data/verifiedPlayerBios';
import { KBO_OFFICIAL_HANDEDNESS } from '../../data/kboOfficialHandedness';
import { applyGmInaugurationChoicesInPlace, resolveGmInaugurationTitle } from '../gmInauguration';
import { KBO_TEAMS } from '../../data/kboTeams';
import {
  computeSangmuScreening,
  enlistPlayerToActiveDuty,
  processMandatorySangmuEnlistments,
  toggleSangmuApplication,
} from '../franchiseSystems';
import { applyTeamNameEditToCareer, undoLastEditorChangeInCareer } from '../editorEngine';
import { setActiveCustomTeamNames } from '../../utils/customTeamNameRegistry';

function testFirstTeamRegisteredAndActiveLimits(): void {
  const countOf = (c: CareerSave, tid: TeamId) => {
    const first = Object.values(c.players).filter((p) => p.teamId === tid && p.rosterTier === '1군');
    return { first, reg: first.length, act: first.filter((p) => p.gameDayActive).length };
  };
  let c = createNewCareer({ teamId: 'LG', gmName: '정원테스트', seed: 9301 });
  const limits = getKboFirstTeamRosterLimits(c);
  assert.deepEqual([limits.maxRegistered, limits.maxGameDayActive, limits.targetStandardCap], [30, 28, 30]);

  // 자동 정비 = 화면과 같은 등록 30 · 출장 28
  const res = autoRebalanceUserClubRoster(c);
  c = res.nextCareer;
  let lg = countOf(c, 'LG');
  assert.equal(lg.reg, 30, res.summary);
  assert.equal(lg.act, 28, res.summary);
  assert.match(res.summary, /등록 30\/30명 · 당일 출장 28\/28명/);
  // 선발 타순 9명 + 당일 예정 선발 + 불펜 전원 출장 보장 (30명 중 2명 미출장은 비등판 휴식 선발에 배정)
  const scheduledStarterId =
    c.teams.LG.rotationOrder[c.teams.LG.nextStarterIdx % Math.max(1, c.teams.LG.rotationOrder.length)];
  for (const id of [...c.teams.LG.lineupOrder, ...(scheduledStarterId ? [scheduledStarterId] : [])]) {
    assert.equal(c.players[id].gameDayActive, true, c.players[id].name);
  }
  for (const id of c.teams.LG.bullpenOrder) {
    if (!c.players[id].injury) {
      assert.equal(c.players[id].gameDayActive, true, `불펜 전원 출장 유지: ${c.players[id].name}`);
    }
  }
  const inactiveRotationCount = c.teams.LG.rotationOrder.filter((id) => !c.players[id].gameDayActive).length;
  assert.equal(inactiveRotationCount, 2, '30명 등록·28명 출장 시 비등판 휴식 선발 2명이 미출장 배정');
  // 한 번 더 눌러도 변화 없음
  const again = countOf(autoRebalanceUserClubRoster(c).nextCareer, 'LG');
  assert.deepEqual([again.reg, again.act], [30, 28]);

  // 출장 정원을 넘긴 기존 세이브는 경기 진행 시 등록은 유지하고 출장만 28명으로 정리 · AI 구단도 같은 정원
  for (const p of lg.first) p.gameDayActive = true;
  c.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 4; i++) c = simulateNextRegularGame(c).nextCareer;
  lg = countOf(c, 'LG');
  assert.ok(lg.reg >= 29 && lg.reg <= 30 && lg.act <= 28, `${lg.reg}/${lg.act}`);
  for (const tid of TEAM_IDS) {
    const t = countOf(c, tid);
    assert.ok(t.reg <= 30 && t.act <= 28, `${tid} ${t.reg}/${t.act}`);
    if (tid !== 'LG') assert.ok(t.reg >= 29, `${tid} AI 등록 인원 (${t.reg})`);
  }

  // 9월 확대 엔트리 34/32 · 포스트시즌 30
  const sept = getKboFirstTeamLimits(c, '2027-09-05');
  assert.deepEqual([sept.maxRegistered, sept.maxGameDayActive, sept.isExpandedPeriod], [34, 32, true]);
  for (const p of Object.values(c.players).filter((x) => x.teamId === 'LG' && x.rosterTier === '2군').slice(0, 4)) {
    p.rosterTier = '1군';
    p.gameDayActive = true;
  }
  for (const p of countOf(c, 'LG').first) p.gameDayActive = true;
  normalizeGameDayActiveInPlace(c, 'LG', { dateIso: '2027-09-05' });
  assert.equal(countOf(c, 'LG').act, 32);
  assert.equal(getKboFirstTeamLimits({ ...c, phase: 'POSTSEASON' }).maxRegistered, 30);

  // 단장이 직접 제외한 선수는 자동 채움 대상이 아님
  const ex = countOf(c, 'LG').first.find((p) => !p.gameDayActive && !p.injury)!;
  ex.gameDayExcludedByUser = true;
  normalizeGameDayActiveInPlace(c, 'LG', { fill: true, dateIso: '2027-09-05' });
  assert.equal(ex.gameDayActive, false);
}

function testFullRecoveryRequiresNoRemainingDays(): void {
  const c = createNewCareer({ teamId: 'LG', gmName: '완전회복테스트', seed: 9302 });
  const p = Object.values(c.players).find(
    (x) => x.teamId === 'LG' && x.rosterTier === '1군' && x.role === '투수' && !x.injury
  )!;
  const setDays = (left: number, total: number) => {
    p.injury = {
      id: 'inj-full', playerId: p.id, playerName: p.name, teamId: 'LG', description: '테스트 염좌',
      severity: '보통', daysTotal: total, daysRemaining: left, occurredRound: 0, occurredDate: '2027-04-01',
    };
    p.gameDayActive = false;
  };
  const activeLg = (x: CareerSave) =>
    Object.values(x.players).filter((q) => q.teamId === 'LG' && q.rosterTier === '1군' && q.gameDayActive).length;
  setDays(1, 300);
  assert.throws(() => decideMedicalReturn(c, p.id, 'full'), /완전 회복을 승인할 수 없습니다/);
  // 경미 부상(2~5일)도 집중 재활로 하루 남김까지 단축
  for (const left of [2, 3, 5]) {
    setDays(left, 5);
    assert.equal(decideMedicalReturn(c, p.id, 'full').nextCareer.players[p.id].injury!.daysRemaining, 1);
  }
  // 집중 재활은 일수만 단축하고 부상 상태는 유지 · 99% 반올림으로 완전회복 표시되지 않음
  setDays(6, 300);
  const rehab = decideMedicalReturn(c, p.id, 'full').nextCareer.players[p.id].injury!;
  assert.deepEqual([rehab.daysRemaining, rehab.rehabProgress, rehab.medicalClearance], [1, 99, '조기복귀가능']);
  // 집중 재활은 선수당 하루 1번 · 비용도 1번만 · 다음 경기일에는 다시 가능
  setDays(30, 40);
  const once = decideMedicalReturn(c, p.id, 'full').nextCareer;
  assert.equal(once.players[p.id].injury!.daysRemaining, 25);
  assert.throws(() => decideMedicalReturn(once, p.id, 'full'), /하루 1번/);
  once.phase = 'REGULAR_SEASON';
  const nextDay = simulateNextRegularGame(once).nextCareer;
  const before = nextDay.players[p.id].injury!.daysRemaining;
  assert.ok(before < 25);
  assert.equal(decideMedicalReturn(nextDay, p.id, 'full').nextCareer.players[p.id].injury!.daysRemaining, before - 5);
  // 잔여 0일이면 승인 → 부상 해제 · 출장 정원 유지
  setDays(0, 14);
  const full = decideMedicalReturn(c, p.id, 'full').nextCareer;
  assert.equal(full.players[p.id].injury, null);
  assert.equal(full.players[p.id].gameDayActive, true);
  assert.ok(activeLg(full) <= 28);
  // 조기 복귀 강행도 출장 28명 유지
  setDays(3, 14);
  const early = decideMedicalReturn(c, p.id, 'early').nextCareer;
  assert.equal(early.players[p.id].injury, null);
  assert.ok(activeLg(early) <= 28);
}

function testMilitarySangmuScreeningAndActiveDuty(): void {
  const base = createNewCareer({ teamId: 'LG', gmName: '병역테스트', seed: 9101 });
  const eligible = Object.values(base.players)
    .filter(
      (p) =>
        p.teamId === 'LG' &&
        p.category === '국내' &&
        p.militaryStatus === '미필' &&
        p.age <= 27 &&
        !p.overseasTrainingLocation &&
        ['1군', '2군', '육성'].includes(p.rosterTier)
    )
    .sort((a, b) => a.age - b.age);
  assert.ok(eligible.length >= 3, 'LG must have at least 3 unserved domestic players for military test');

  // (a) 즉시 입대 = 현역 (상무 아님)
  const ad = enlistPlayerToActiveDuty(base, eligible[0].id).nextCareer.players[eligible[0].id];
  assert.equal(ad.militaryStatus, '복무 중');
  assert.equal(ad.militaryServiceBranch, '현역', 'Immediate enlistment must be active duty, not Sangmu');

  // (b) 지원하지 않은 사용자 구단 20~26세 선수는 정기 선발에서 상무로 뽑히지 않음
  const applicant = eligible[1];
  const nonApplicants = eligible.filter((p) => p.id !== applicant.id && p.age <= 26);
  const applied = toggleSangmuApplication(base, applicant.id).nextCareer;
  const selRun = structuredClone(applied);
  processMandatorySangmuEnlistments(selRun, new SeededRng(77));
  for (const p of nonApplicants) {
    assert.notEqual(
      selRun.players[p.id].militaryServiceBranch,
      '상무',
      `${p.name} did not apply, so must not be selected for Sangmu`
    );
  }
  assert.deepEqual(selRun.sangmuApplicantIds, [], 'Applicant list resets after selection');
  const report = selRun.lastSangmuSelectionReport!;
  assert.ok(report.selected.length >= 8 && report.selected.length <= 19, `league-wide Sangmu intake realistic (${report.selected.length})`);
  // [패치 2026.12.16-20] 단계별 선발: 원서 마감 → 1차 서류 → 2차 체력검정 → 최종 → 입대
  assert.deepEqual(report.stages?.map((s) => s.key), ['apply', 'document', 'fitness', 'final', 'enlist']);
  const myResult = report.applicants?.find((a) => a.playerId === applicant.id);
  assert.ok(myResult, 'User applicant must have a stage result');
  assert.equal(
    selRun.players[applicant.id].militaryServiceBranch === '상무',
    myResult!.result === '최종 합격',
    'Stage result must match enlistment'
  );
  assert.ok((report.documentPassCount ?? 0) >= report.selected.length, 'Document pass list must be larger than final intake');
  assert.ok(
    (report.applicants ?? []).filter((a) => a.result === '최종 합격').length <= report.selected.length,
    'Final passers are enlisted'
  );
  // 장기 부상 지원자는 서류 합격해도 체력검정 불합격
  const injApplied = structuredClone(applied);
  injApplied.players[applicant.id].injury = { ...(injApplied.players[applicant.id].injury ?? {}), daysRemaining: 60 } as never;
  processMandatorySangmuEnlistments(injApplied, new SeededRng(77));
  const injRes = injApplied.lastSangmuSelectionReport!.applicants!.find((a) => a.playerId === applicant.id)!;
  assert.ok(['서류 탈락', '체력검정 불합격'].includes(injRes.result), `injured applicant cannot pass (${injRes.result})`);
  assert.notEqual(injApplied.players[applicant.id].militaryServiceBranch, '상무');

  // (c) 심사 점수는 1·2군 성적 반영 (2군 맹타자가 부진자보다 높은 점수)
  const batter = Object.values(base.players).find((p) => p.role === '타자' && p.category === '국내')!;
  const hot = structuredClone(batter);
  hot.futuresStats = { G: 80, AB: 280, H: 98, HR: 14, RBI: 60, outs: 0, ER: 0, SO: 0, W: 0, L: 0, BB: 40, B2: 20 };
  const cold = structuredClone(batter);
  cold.futuresStats = { G: 80, AB: 280, H: 55, HR: 1, RBI: 20, outs: 0, ER: 0, SO: 0, W: 0, L: 0, BB: 15, B2: 6 };
  assert.ok(
    computeSangmuScreening(hot).score > computeSangmuScreening(cold).score + 10,
    'Sangmu screening must reward strong Futures performance'
  );
}

function testEditorTeamNameEdit(): void {
  const base = createNewCareer({ teamId: 'LG', gmName: '구단명테스트', seed: 9102 });
  const originalName = KBO_TEAMS['LG'].name;
  const { nextCareer } = applyTeamNameEditToCareer(base, 'LG', '서울 트윈스', '서울', 'INGAME');
  // 구장명 편집 추가(2026-12-18) 후에는 현재 홈구장명(stadium)도 함께 저장됨 → 이름·약칭만 비교
  assert.equal(nextCareer.customTeamNames?.LG?.name, '서울 트윈스');
  assert.equal(nextCareer.customTeamNames?.LG?.shortName, '서울');
  setActiveCustomTeamNames(nextCareer.customTeamNames);
  assert.equal(KBO_TEAMS['LG'].name, '서울 트윈스');
  assert.equal(KBO_TEAMS['LG'].shortName, '서울');
  const undone = undoLastEditorChangeInCareer(nextCareer).nextCareer;
  assert.equal(undone.customTeamNames?.LG, undefined, 'Undo restores default team name');
  setActiveCustomTeamNames(undone.customTeamNames);
  assert.equal(KBO_TEAMS['LG'].name, originalName);
  assert.throws(() => applyTeamNameEditToCareer(base, 'LG', '', '', 'INGAME'), /변경된 구단명(?: 또는 구장명)?이 없습니다/);
  setActiveCustomTeamNames(null);
}

/**
 * In-memory mock localStorage with configurable byte quota to test
 * 100+ repeated saves, backup pruning, legacy migration, and QuotaExceeded failure protection.
 */
class MockLocalStorage implements Storage {
  private map = new Map<string, string>();
  public maxBytes: number;
  public failNextSetItem = false;

  constructor(maxBytes = 5 * 1024 * 1024) {
    this.maxBytes = maxBytes;
  }

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  getTotalBytes(): number {
    let total = 0;
    for (const [k, v] of this.map.entries()) {
      total += (k.length + v.length) * 2;
    }
    return total;
  }

  setItem(key: string, value: string): void {
    if (this.failNextSetItem) {
      throw new Error('QuotaExceededError: simulated write failure');
    }
    const prev = this.map.get(key);
    const prevBytes = prev !== undefined ? (key.length + prev.length) * 2 : 0;
    const nextBytes = (key.length + value.length) * 2;
    if (this.getTotalBytes() - prevBytes + nextBytes > this.maxBytes) {
      throw new Error('QuotaExceededError: mock localStorage quota exceeded');
    }
    this.map.set(key, value);
  }
}

function testRotationLineupBullpenReordering() {
  let career = createNewCareer({ teamId: 'LG', gmName: '로테이션테스터', seed: 7701 });
  career.phase = 'REGULAR_SEASON';

  // Simulate 2 games so starters accumulate real pitching records and nextStarterIdx advances
  career = simulateNextRegularGame(career).nextCareer;
  career = simulateNextRegularGame(career).nextCareer;

  const team = career.teams[career.playerTeamId];
  assert.ok(team.rotationOrder.length >= 5, 'Starting rotation must have at least 5 pitchers');

  const origRot = [...team.rotationOrder];
  const origNextIdx = team.nextStarterIdx % origRot.length;
  const expectedNextStarterId = origRot[origNextIdx];

  // Snapshot existing pitching records before reordering
  const statsSnapshot = new Map<string, { G: number | null; outs: number | null; fatigue: number; lastDate?: string }>();
  for (const pid of origRot) {
    const p = career.players[pid];
    const ps = p.stats as PitcherStats;
    statsSnapshot.set(pid, {
      G: ps.G,
      outs: ps.outs,
      fatigue: p.fatigue,
      lastDate: p.lastPitchedDate,
    });
  }

  // 1) Move 5선발 (idx 4) -> 1선발 (idx 0)
  let moved = reorderStartingRotation(career, 4, 0);
  const rotAfter5to1 = moved.teams[moved.playerTeamId].rotationOrder;
  assert.deepEqual(
    rotAfter5to1.slice(0, 5),
    [origRot[4], origRot[0], origRot[1], origRot[2], origRot[3]],
    'Moving 5th starter to 1st must shift 1..4 down cleanly'
  );
  assert.equal(
    rotAfter5to1[moved.teams[moved.playerTeamId].nextStarterIdx],
    expectedNextStarterId,
    'Moving 5th starter to 1st must preserve next scheduled starter turn'
  );

  // 2) Move 1선발 (idx 0) -> 5선발 (idx 4)
  moved = reorderStartingRotation(moved, 0, 4);
  const rotBack = moved.teams[moved.playerTeamId].rotationOrder;
  assert.deepEqual(rotBack.slice(0, 5), origRot.slice(0, 5), 'Moving 1st back to 5th must restore original order');
  assert.equal(
    rotBack[moved.teams[moved.playerTeamId].nextStarterIdx],
    expectedNextStarterId,
    'Moving 1st back to 5th must still preserve next scheduled starter turn'
  );

  // 3) Move 4선발 (idx 3) -> 2선발 (idx 1)
  moved = reorderStartingRotation(moved, 3, 1);
  const rot4to2 = moved.teams[moved.playerTeamId].rotationOrder;
  assert.deepEqual(
    rot4to2.slice(0, 5),
    [origRot[0], origRot[3], origRot[1], origRot[2], origRot[4]],
    'Moving 4th starter to 2nd must shift remaining starters in exact order'
  );
  assert.equal(
    rot4to2[moved.teams[moved.playerTeamId].nextStarterIdx],
    expectedNextStarterId,
    'Moving 4th starter to 2nd must preserve next scheduled starter turn'
  );

  // Confirm zero pitching record loss across all starters
  for (const pid of origRot) {
    const p = moved.players[pid];
    const ps = p.stats as PitcherStats;
    const snap = statsSnapshot.get(pid)!;
    assert.equal(ps.G, snap.G, `Pitcher ${p.name} G must remain preserved`);
    assert.equal(ps.outs, snap.outs, `Pitcher ${p.name} outs must remain preserved`);
    assert.equal(p.fatigue, snap.fatigue, `Pitcher ${p.name} fatigue must remain preserved`);
    assert.equal(p.lastPitchedDate, snap.lastDate, `Pitcher ${p.name} lastPitchedDate must remain preserved`);
  }

  // 4) Batting lineup direct reorder: 9번 <-> 1번 맞바꾸기 & preserve fielding positions
  const origLineup = [...moved.teams[moved.playerTeamId].lineupOrder];
  const origPositions = { ...moved.teams[moved.playerTeamId].lineupPositions };
  assert.equal(origLineup.length, 9, 'Starting lineup must have 9 batters');
  const afterLineupMove = reorderLineupOrder(moved, 8, 0);
  assert.deepEqual(
    afterLineupMove.teams[afterLineupMove.playerTeamId].lineupOrder,
    [origLineup[8], ...origLineup.slice(1, 8), origLineup[0]],
    'Moving 9th batter to 1st must swap the two batters (others stay in place)'
  );
  for (const bid of origLineup) {
    assert.equal(
      afterLineupMove.teams[afterLineupMove.playerTeamId].lineupPositions[bid],
      origPositions[bid],
      'Lineup reorder must preserve every batter fielding position'
    );
  }

  // 5) Bullpen direct reorder: last -> 1st
  const afterBpNorm = reorderBullpen(afterLineupMove, 0, 0);
  const bpBefore = [...afterBpNorm.teams[afterBpNorm.playerTeamId].bullpenOrder];
  assert.ok(bpBefore.length >= 3, 'Must have at least 3 bullpen pitchers');
  const lastIdx = bpBefore.length - 1;
  const afterBpMove = reorderBullpen(afterBpNorm, lastIdx, 0);
  assert.deepEqual(
    afterBpMove.teams[afterBpMove.playerTeamId].bullpenOrder,
    [bpBefore[lastIdx], ...bpBefore.slice(0, lastIdx)],
    'Moving last bullpen pitcher to 1st must auto-shift remaining relievers'
  );
}

function testMultiYearFaLimitAndSeasonRollover() {
  let career = createNewCareer({ teamId: '한화', gmName: 'FA테스터', seed: 7702 });
  career.finances.cashBalanceBillion = 350;

  // 1) 2027 pre-season FA cycle: sign MAX_EXTERNAL_FA_PER_CLUB (2) external FAs
  assert.equal(career.season, 2027);
  assert.equal(getFaMarketCycleSeason(career), 2027);

  // Ensure at least 3 external FA candidates exist in 2027 pre-season market
  const externalCandidates2027 = Object.values(career.players)
    .filter((p) => p.teamId !== '한화' && p.category === '국내' && p.role === '타자' && p.rosterTier === '1군' && !p.signedAsFaSeason)
    .slice(0, 3);
  assert.equal(externalCandidates2027.length, 3);
  for (const cand of externalCandidates2027) {
    cand.formerTeamId = cand.teamId;
    cand.rosterTier = 'FA';
    cand.serviceYears = 9;
    cand.age = 29;
    cand.birthDate = '1998-04-10';
    cand.ability = 78;
    cand.contract.yearsRemaining = 0;
    cand.contract.status = '만료';
    cand.contract.isFAEligible = true;
    cand.contract.faGrade = 'C';
  }
  syncFaCompetitionMarketInPlace(career, '2027-01-15');

  career.finances.cashBalanceBillion = 500;
  const signed2027Ids: string[] = [];
  for (let i = 0; i < MAX_EXTERNAL_FA_PER_CLUB; i++) {
    const target = externalCandidates2027[i];
    const res = signExternalFaPlayer(career, target.id, 3, 140);
    assert.equal(res.accepted, true, `2027 external FA #${i + 1} must be accepted`);
    career = res.nextCareer;
    career.pendingFaProtection = null;
    signed2027Ids.push(target.id);
  }
  assert.equal(
    getTeamExternalFaSigningCount(career, '한화'),
    MAX_EXTERNAL_FA_PER_CLUB,
    '2027 external FA signing count must equal cap after 2 signings'
  );

  // Confirm 3rd external FA in the SAME 2027 pre-season cycle is still blocked by KBO rule
  assert.throws(
    () => signExternalFaPlayer(career, externalCandidates2027[2].id, 2, 40),
    /단일 시즌.*외부 FA 영입은 최대/,
    'Exceeding external FA limit within same 2027 season must still throw'
  );

  // 2) Transition to 2027 OFFSEASON (2028 FA stove league!)
  career.phase = 'OFFSEASON';
  career.currentDate = '2027-11-20';
  assert.equal(
    getFaMarketCycleSeason(career),
    2028,
    '2027 OFFSEASON FA market cycle must map to 2028 season'
  );
  assert.equal(
    getTeamExternalFaSigningCount(career, '한화'),
    0,
    '2027 OFFSEASON (2028 FA market) must start with 0 external FA signings (no 2027 carryover!)'
  );

  // Prepare an external FA for 2028 offseason signing
  const ext2028Target = Object.values(career.players).find(
    (p) => p.teamId !== '한화' && p.category === '국내' && p.role === '타자' && p.rosterTier === '1군'
  )!;
  ext2028Target.formerTeamId = ext2028Target.teamId;
  ext2028Target.rosterTier = 'FA';
  ext2028Target.serviceYears = 9;
  ext2028Target.age = 28;
  ext2028Target.birthDate = '1999-06-15';
  ext2028Target.ability = 80;
  ext2028Target.contract.yearsRemaining = 0;
  ext2028Target.contract.status = '만료';
  ext2028Target.contract.isFAEligible = true;
  ext2028Target.contract.faGrade = 'C';
  releaseExpiredFaPlayersToMarket(career, '2027-11-20');

  // Sign 4-year multi-year FA contract in 2027 OFFSEASON -> MUST NOT throw '단일 시즌 초과'!
  const sign2028Res = signExternalFaPlayer(career, ext2028Target.id, 4, 180);
  assert.equal(sign2028Res.accepted, true, '2028 offseason FA signing after 2027 FA signings must succeed');
  career = sign2028Res.nextCareer;
  career.pendingFaProtection = null;

  const signed2028Player = career.players[ext2028Target.id];
  assert.equal(signed2028Player.signedAsFaSeason, 2028, 'Offseason FA signedAsFaSeason must be 2028');
  assert.equal(signed2028Player.contract.startSeason, 2028, 'Offseason FA contract startSeason must be 2028');
  assert.equal(signed2028Player.contract.endSeason, 2031, '4-year 2028 FA contract endSeason must be 2031');
  assert.equal(signed2028Player.contract.yearsRemaining, 4);

  // 3) Advance to 2028 REGULAR_SEASON and verify contract years & finances
  career = advanceToNextSeason(career).nextCareer;
  assert.equal(career.season, 2028);
  assert.equal(
    career.players[ext2028Target.id].contract.yearsRemaining,
    4,
    '4-year FA signed in 2027 offseason must keep full 4 years remaining entering 2028 season'
  );
  assert.equal(
    career.players[signed2027Ids[0]].contract.yearsRemaining,
    2,
    '3-year FA signed in 2027 pre-season must have 2 years remaining entering 2028 season'
  );

  // 4) Advance to 2028 OFFSEASON -> 2029 FA cycle must reset to 0 again
  career.phase = 'OFFSEASON';
  assert.equal(getFaMarketCycleSeason(career), 2029);
  assert.equal(getTeamExternalFaSigningCount(career, '한화'), 0);
}

function testTenConsecutiveSeasons2027To2037() {
  let career = createNewCareer({ teamId: 'LG', gmName: '10년연속테스터', seed: 7703 });
  career.phase = 'REGULAR_SEASON';
  career.finances.cashBalanceBillion = 220;

  // Pick a young 1군 batter to track age, serviceYears, and careerStats across 2027 -> 2037
  const trackedPlayer = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군' && p.age <= 24 && p.birthDate
  )!;
  assert.ok(trackedPlayer, 'Must find a young 1군 batter to track across 10 seasons');
  const trackedId = trackedPlayer.id;
  const initialAge = trackedPlayer.age;
  const initialService = trackedPlayer.serviceYears;
  const initialCareerHits = trackedPlayer.careerStats?.H ?? 0;
  const initialSeasonHistoryCount = (career.seasonHistory ?? []).length;

  let cumulativeRecordedHits = 0;

  for (let targetSeason = 2027; targetSeason < 2037; targetSeason++) {
    assert.equal(career.season, targetSeason, `Expected season ${targetSeason}`);

    // Simulate 3 regular games so gamesLedger, stats, finances, and standings populate
    for (let g = 0; g < 3; g++) {
      career = simulateNextRegularGame(career).nextCareer;
    }

    // Record known season hits on tracked player if still active so we verify careerStats accumulation
    const tp = career.players[trackedId];
    if (tp && tp.rosterTier !== '은퇴' && tp.rosterTier !== '해외이적') {
      const bs = tp.stats as BatterStats;
      bs.G = Math.max(bs.G ?? 0, 10);
      bs.PA = (bs.PA ?? 0) + 20;
      bs.AB = (bs.AB ?? 0) + 18;
      bs.H = (bs.H ?? 0) + 7;
      bs.TB = (bs.TB ?? 0) + 10;
      cumulativeRecordedHits += bs.H;
    }

    // Enter offseason & release expired FAs
    career.phase = 'OFFSEASON';
    releaseExpiredFaPlayersToMarket(career, `${targetSeason}-11-18`);
    assert.equal(
      getFaMarketCycleSeason(career),
      targetSeason + 1,
      `Offseason after ${targetSeason} must use ${targetSeason + 1} FA cycle`
    );

    // Advance to next season
    career = advanceToNextSeason(career).nextCareer;
    const nextSeason = targetSeason + 1;
    assert.equal(career.season, nextSeason, `Must advance cleanly to ${nextSeason}`);

    // Verify zero duplicate seasonHistory entries
    const seasonHistoryYears = (career.seasonHistory ?? []).map((s) => s.season);
    assert.equal(
      new Set(seasonHistoryYears).size,
      seasonHistoryYears.length,
      `seasonHistory must not contain duplicate seasons at ${nextSeason}`
    );

    // Verify zero duplicate FA coaches
    const coachKeys = (career.faCoaches ?? []).map((c) => `${c.id}::${c.name}`);
    assert.equal(
      new Set(coachKeys).size,
      coachKeys.length,
      `faCoaches must not contain duplicates at ${nextSeason}`
    );

    // Verify club finances remain valid numbers & seasonal counters reset cleanly
    assert.ok(
      career.finances.cashBalanceBillion !== null && Number.isFinite(career.finances.cashBalanceBillion),
      `cashBalanceBillion must stay finite in ${nextSeason}`
    );
    assert.equal(career.finances.seasonRevenueBillion, 0, `seasonRevenueBillion must reset in ${nextSeason}`);
    assert.equal(career.finances.operatingExpenseBillion ?? 0, 0, `operatingExpenseBillion must reset in ${nextSeason}`);
    assert.equal(career.finances.payrollPaidBillion ?? 0, 0, `payrollPaidBillion must reset in ${nextSeason}`);
    assert.equal(
      career.finances.seasonExpenseBillion,
      Number((career.finances.signingBonusPaidBillion ?? 0).toFixed(2)),
      `seasonExpenseBillion must reset previous-season expenses and retain only new-season signing bonuses in ${nextSeason}`
    );

    // Verify all 10 clubs have complete deduplicated 9-man lineups and >=5-man rotations
    for (const tid of TEAM_IDS) {
      const ts = career.teams[tid];
      assert.equal(ts.lineupOrder.length, 9, `${tid} must have 9 batters in ${nextSeason}`);
      assert.equal(
        new Set(ts.lineupOrder).size,
        9,
        `${tid} lineupOrder must have zero duplicates in ${nextSeason}`
      );
      assert.ok(ts.rotationOrder.length >= 5, `${tid} must have >= 5 starters in ${nextSeason}`);
      assert.equal(
        new Set(ts.rotationOrder).size,
        ts.rotationOrder.length,
        `${tid} rotationOrder must have zero duplicates in ${nextSeason}`
      );
      const rotSet = new Set(ts.rotationOrder);
      assert.ok(
        ts.bullpenOrder.every((id) => !rotSet.has(id)),
        `${tid} bullpenOrder must not overlap rotationOrder in ${nextSeason}`
      );
    }
  }

  assert.equal(career.season, 2037, 'Career must reach 2037 season cleanly after 10 transitions');
  assert.equal(
    (career.seasonHistory ?? []).length,
    initialSeasonHistoryCount + 10,
    'All 10 completed seasons (2027~2036) must be archived alongside baseline history without duplicates'
  );
  for (let s = 2027; s <= 2036; s++) {
    assert.ok(
      (career.seasonHistory ?? []).some((h) => h.season === s),
      `Season ${s} must exist in seasonHistory`
    );
  }

  const trackedFinal = career.players[trackedId];
  assert.equal(
    trackedFinal.age,
    initialAge + 10,
    `Tracked player age must advance exactly +10 across 2027->2037 (initial ${initialAge}, final ${trackedFinal.age})`
  );
  assert.ok(
    trackedFinal.serviceYears >= initialService + 5,
    'Tracked player serviceYears must progress over multi-season play'
  );
  assert.ok(
    (trackedFinal.careerStats?.H ?? 0) >= initialCareerHits + cumulativeRecordedHits,
    'Tracked player careerStats.H must preserve and accumulate all 10 seasons of hits'
  );
}

function testRepeated100PlusSavesAndFailureProtection() {
  const prevLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const mockLs = new MockLocalStorage(4 * 1024 * 1024);
  (globalThis as Record<string, unknown>).localStorage = mockLs;
  __resetStorageMemoryCacheForTests();

  try {
    let career = createNewCareer({ teamId: '삼성', gmName: '세이브테스터', seed: 7704 });
    career.phase = 'REGULAR_SEASON';
    const baseCareerId = career.careerId;

    // 1) Initial manual save
    const firstManual = saveManualCareer(career);
    assert.equal(firstManual.ok, true, 'Initial manual save must succeed');
    const manualSlotId = getManualSlotId(baseCareerId);
    assert.equal(firstManual.savedCareer.careerId, manualSlotId);

    // 2) Perform 110 repeated auto-saves with backup snapshots + 15 repeated manual saves
    let autoSizeAfter10 = 0;
    let autoSizeAfter110 = 0;
    for (let i = 1; i <= 110; i++) {
      const prevSnap: CareerSave = { ...career, gamesPlayed: i - 1, version: `v4.70.${i - 1}` };
      career = {
        ...career,
        gamesPlayed: i,
        version: `v4.70.${i}`,
        // Inject repeated duplicate transaction/news entries to prove storage deduplication works
        transactionLogs: [
          {
            id: `tx-dup-fixed`,
            date: '2027-04-01',
            type: '엔트리',
            teamId: '삼성',
            summary: '중복 로그 정리 검증',
          },
          ...(career.transactionLogs ?? []),
        ],
      };
      const autoRes = saveAutoCareer(career, prevSnap);
      assert.equal(autoRes.ok, true, `Auto-save #${i} must succeed`);

      if (i % 10 === 0) {
        const manRes = saveManualCareer({ ...career, gamesPlayed: i });
        assert.equal(manRes.ok, true, `Manual save #${i / 10} must succeed`);
      }

      if (i === 10) autoSizeAfter10 = mockLs.getTotalBytes();
      if (i === 110) autoSizeAfter110 = mockLs.getTotalBytes();
    }

    // Verify NO unbounded storage growth across 110 repeated saves
    const growthRatio = autoSizeAfter110 / Math.max(1, autoSizeAfter10);
    assert.ok(
      growthRatio < 1.35,
      `Storage size must stay bounded across 110 saves (after10=${autoSizeAfter10}B, after110=${autoSizeAfter110}B, ratio=${growthRatio.toFixed(2)})`
    );

    // Verify manual and auto slots are strictly separated (exact 2 slots, overwriting same slots)
    const opts = listContinueOptions();
    assert.equal(
      opts.savedCareers.length,
      2,
      `110 auto-saves + 12 manual saves on same career must produce exactly 2 slots (manual + auto), got ${opts.savedCareers.length}`
    );
    const manualSlot = opts.savedCareers.find((s) => s.slotKind === 'manual');
    const autoSlot = opts.savedCareers.find((s) => s.slotKind === 'auto');
    assert.ok(manualSlot && autoSlot, 'Both manual and auto slots must exist separately');

    // Verify rolling auto-save backups are strictly capped at MAX_AUTO_SAVE_BACKUPS (3)
    const backups = listBackupsForCareer(autoSlot.careerId);
    assert.equal(
      backups.length,
      MAX_AUTO_SAVE_BACKUPS,
      `Auto-save backups must keep strictly latest ${MAX_AUTO_SAVE_BACKUPS} entries (got ${backups.length})`
    );
    assert.equal(backups[0].gamesPlayed, 109, 'Most recent auto backup must be game 109');
    assert.equal(backups[1].gamesPlayed, 108, '2nd auto backup must be game 108');
    assert.equal(backups[2].gamesPlayed, 107, '3rd auto backup must be game 107');

    // Verify manual save isolation: auto-save 111 must NOT overwrite manual slot (still at 110)
    const auto111 = saveAutoCareer({ ...career, gamesPlayed: 111, version: 'v4.70.111' }, career);
    assert.equal(auto111.ok, true);
    const loadedManual = loadCareerById(manualSlot.careerId)!;
    const loadedAuto = loadCareerById(autoSlot.careerId)!;
    assert.equal(loadedManual.gamesPlayed, 110, 'Manual slot must remain untouched by subsequent auto-save');
    assert.equal(loadedAuto.gamesPlayed, 111, 'Auto slot must reflect latest auto-save (111)');

    // Verify duplicate transaction log was deduplicated
    const dupCount = loadedAuto.transactionLogs.filter((t) => t.id === 'tx-dup-fixed').length;
    assert.equal(dupCount, 1, 'Duplicate transaction logs must be removed on save');

    // Verify storage usage report accuracy
    const usage = getSyncStorageUsageSnapshot();
    assert.equal(usage.manualSlotCount, 1);
    assert.equal(usage.autoSlotCount, 1);
    assert.equal(usage.autoBackupCount, MAX_AUTO_SAVE_BACKUPS);
    assert.ok(usage.localStorageBytes > 0);

    // Verify restore from auto backup #2 (game 109)
    const restored = restoreCareerFromBackup(autoSlot.careerId, 1);
    assert.ok(restored && restored.gamesPlayed === 109, 'Restoring auto backup must work cleanly');

    // 3) Simulate save failure (QuotaExceededError) -> existing saved data MUST remain intact!
    const beforeFailLoaded = loadCareerById(manualSlot.careerId)!;
    assert.equal(beforeFailLoaded.gamesPlayed, 110);
    mockLs.failNextSetItem = true;
    const failedSave = saveCareer(
      { ...beforeFailLoaded, gamesPlayed: 999, label: 'CORRUPTED_SHOULD_NOT_SAVE' },
      undefined,
      { mode: 'manual', skipAutoBackup: true }
    );
    mockLs.failNextSetItem = false;
    assert.equal(failedSave, false, 'Simulated quota failure must return false');
    assert.ok(getLastSaveError(), 'Failed save must record a descriptive error message');

    const afterFailLoaded = loadCareerById(manualSlot.careerId)!;
    assert.equal(
      afterFailLoaded.gamesPlayed,
      110,
      'On save failure, existing valid save data must remain completely protected'
    );
    assert.notEqual(afterFailLoaded.label, 'CORRUPTED_SHOULD_NOT_SAVE');

    // Verify getAutoSlotId helper works cleanly when loaded from a manual slot
    const autoFromManual = saveAutoCareer(afterFailLoaded);
    assert.equal(autoFromManual.savedCareer.careerId, getAutoSlotId(baseCareerId));
  } finally {
    __resetStorageMemoryCacheForTests();
    (globalThis as Record<string, unknown>).localStorage = prevLocalStorage;
  }
}

function testLegacySaveCompatibilityAndExportImport() {
  const prevLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  const mockLs = new MockLocalStorage(5 * 1024 * 1024);
  (globalThis as Record<string, unknown>).localStorage = mockLs;
  __resetStorageMemoryCacheForTests();

  try {
    // 1) Preserved Hanwha v4.60.30 master save loads with zero data loss
    const rawMasterCount = Object.keys(createPreservedHanwhaCareer().players).length;
    const master = loadCareerById('career_hanwha_v46030_master');
    assert.ok(master, 'Preserved Hanwha v4.60.30 master save must load');
    assert.equal(master.playerTeamId, '한화');
    assert.equal(master.gamesPlayed, 9);
    assert.equal(
      Object.keys(master.players).length,
      rawMasterCount,
      'Master save must retain exact original player count with zero data loss'
    );

    // 2) JSON Export & Import round-trip (both plain JSON and compressed payload)
    const exportedJson = exportCareerJson(master);
    const importedPlain = importCareerJson(exportedJson);
    assert.equal(importedPlain.playerTeamId, '한화');
    assert.equal(importedPlain.gamesPlayed, 9);
    assert.equal(Object.keys(importedPlain.players).length, Object.keys(master.players).length);

    const compressedExport = compressSavePayload(exportedJson);
    const importedCompressed = importCareerJson(compressedExport);
    assert.equal(importedCompressed.playerTeamId, '한화');
    assert.equal(importedCompressed.gamesPlayed, 9);
    // 예전 방식(들여쓰기)으로 내보낸 파일도 그대로 불러올 수 있어야 함
    const importedIndented = importCareerJson(`\n${JSON.stringify(JSON.parse(exportedJson), null, 2)}\n`);
    assert.equal(Object.keys(importedIndented.players).length, Object.keys(master.players).length);

    // 3) Legacy v1 uncompressed localStorage key auto-migration without data loss
    __resetStorageMemoryCacheForTests();
    mockLs.clear();
    const legacyCareer = createNewCareer({ teamId: 'KIA', gmName: '레거시단장', seed: 7705 });
    legacyCareer.gamesPlayed = 24;
    // Allow writing raw uncompressed legacy JSON (~6MB+), then tighten quota to 4MB to prove migration shrinks it
    mockLs.maxBytes = 16 * 1024 * 1024;
    mockLs.setItem(
      'kbo_gm_2026_careers_v1',
      JSON.stringify({ [legacyCareer.careerId]: legacyCareer })
    );
    const bytesBeforeMigration = mockLs.getTotalBytes();
    mockLs.maxBytes = 4 * 1024 * 1024;

    const migratedLoaded = loadCareerById(legacyCareer.careerId);
    assert.ok(migratedLoaded, 'Legacy v1 save must auto-migrate and load cleanly');
    assert.equal(migratedLoaded.playerTeamId, 'KIA');
    assert.equal(migratedLoaded.gamesPlayed, 24);
    assert.equal(
      mockLs.getItem('kbo_gm_2026_careers_v1'),
      null,
      'Bloated legacy v1 localStorage key must be cleaned up after lossless migration'
    );
    assert.ok(
      mockLs.getTotalBytes() < bytesBeforeMigration * 0.35,
      `Compression migration must reduce storage size by >65% (before=${bytesBeforeMigration}B, after=${mockLs.getTotalBytes()}B)`
    );
  } finally {
    __resetStorageMemoryCacheForTests();
    (globalThis as Record<string, unknown>).localStorage = prevLocalStorage;
  }
}

function testReal2027ForeignAndAsiaQuotaRosters() {
  const career = createNewCareer({ teamId: 'LG', gmName: '외국인검증', seed: 20271209 });
  const getActiveForeigns = (tid: (typeof TEAM_IDS)[number]) =>
    Object.values(career.players).filter(
      (p) =>
        p.teamId === tid &&
        (p.category === '외국인' || p.category === '아시아쿼터') &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== 'FA'
    );

  // 모든 10개 구단 2027 아시아쿼터 전원 실존 선수 확정 확인
  const expectedAsiaQuota: Partial<Record<(typeof TEAM_IDS)[number], string>> = {
    LG: '준 케네딘',
    한화: '왕옌창',
    SSG: '이와시토 다이킨',
    삼성: '젝 오러클룬',
    NC: '토도',
    KT: '루이즈 소푸',
    롯데: '이이무로 쇼토',
    KIA: '시라카워 케이수',
    두산: '타카도 타쿠트',
    키움: '후쿠타닌 코진',
  };
  for (const tid of TEAM_IDS) {
    const regs = getActiveForeigns(tid).filter((p) => p.category === '외국인');
    const aq = getActiveForeigns(tid).filter((p) => p.category === '아시아쿼터');
    assert.equal(regs.length, 3, `${tid} must have exactly 3 active regular foreign players`);
    assert.equal(aq.length, 1, `${tid} must have exactly 1 active Asia Quota player`);
    assert.equal(aq[0].name, expectedAsiaQuota[tid], `${tid} Asia Quota must be ${expectedAsiaQuota[tid]}`);
  }

  // 공석 구단 자동 충원 가상 외국인 6인(KT 1 · 두산 2 · NC 3) 및 비중복 가상 프로필 배정 확인
  // (삼성은 2026-12-18 브라이언 마타 영입으로 가상 외국인 제거 · 실존 3+1 완비)
  assert.equal(career.players['vfor-2027-SS-SP1'], undefined, 'Samsung virtual foreign pitcher must be removed');
  const mata = career.players['2027-SS-MATA'];
  assert.ok(
    mata &&
      mata.teamId === '삼성' &&
      mata.name === '브라이언 마타' &&
      mata.originType === 'real' &&
      mata.category === '외국인' &&
      mata.rosterTier === '1군' &&
      mata.nationality === '베네수엘라' &&
      mata.contract.totalValue === 900_000,
    'Samsung real foreign pitcher Bryan Mata must be registered'
  );
  const virtualFillIds = [
    'vfor-2027-OB-SP1',
    'vfor-2027-OB-RF1',
    'vfor-2027-NC-SP1',
  ];
  const virtualPortraitUrls = new Set<string>();
  for (const vid of virtualFillIds) {
    const vp = career.players[vid];
    assert.ok(vp && vp.rosterTier === '1군' && vp.originType === 'virtual', `${vid} must be active virtual foreigner`);
    assert.ok(
      vp.licensedPhotoUrl && vp.licensedPhotoUrl.includes('/portraits/virtual/'),
      `${vid} must have assigned virtual portrait URL (got ${vp.licensedPhotoUrl})`
    );
    virtualPortraitUrls.add(vp.licensedPhotoUrl);
  }
  assert.equal(virtualPortraitUrls.size, virtualFillIds.length, 'All 3 remaining virtual fill foreigners must have unique portraits');

  // 주요 2027 신규·다년·재계약 외국인 확인 (2026-12-24 기준 반영)
  const hasActive = (tid: (typeof TEAM_IDS)[number], name: string) =>
    getActiveForeigns(tid).some((p) => p.name === name);
  assert.ok(hasActive('LG', '트리스턴 백') && hasActive('LG', '톨허스토') && hasActive('LG', '오스턴'));
  assert.ok(hasActive('한화', '트로우 왓센') && hasActive('한화', '제신 숄튼즈') && hasActive('한화', '스튜어트 페어차일'));
  assert.ok(hasActive('SSG', '페드라 아빌로') && hasActive('SSG', '라이안 리차드센') && hasActive('SSG', '리즈 하인스'));
  assert.ok(hasActive('삼성', '후라드') && hasActive('삼성', '브라이언 마타') && hasActive('삼성', '디아스'));
  assert.ok(hasActive('NC', '제이슨 알렉산도') && hasActive('NC', '에드워드 줄리안'));
  assert.ok(hasActive('KT', '데이비즈 대니알') && hasActive('KT', '마이클 로렌즌') && hasActive('KT', '힐리어도'));
  assert.ok(hasActive('롯데', '레이예즈') && hasActive('롯데', '로드리게즈') && hasActive('롯데', '비슬린'));
  assert.ok(hasActive('KIA', '네이르') && hasActive('KIA', '올렌') && hasActive('KIA', '카스트라'));
  assert.ok(hasActive('두산', '호소 수아레스'));
  assert.ok(hasActive('키움', '알칸타로') && hasActive('키움', '데이비센') && hasActive('키움', '케스틴 히우로'));

  // SSG 페드라 아빌로 2년 310만 달러 다년 계약 확인
  const avila = Object.values(career.players).find((p) => p.teamId === 'SSG' && p.name === '페드라 아빌로')!;
  assert.equal(avila.contract.years, 2);
  assert.equal(avila.contract.endSeason, 2028);
  assert.equal(avila.contract.totalValue, 3_100_000);

  // NC 라일린 MLB 메츠 · KT 스기모트 소프트뱅크 해외이적 처리 확인
  const riley = Object.values(career.players).find((p) => p.teamId === 'NC' && p.name === '라일린');
  assert.equal(riley?.rosterTier, '해외이적');
  const sugimoto = Object.values(career.players).find((p) => p.teamId === 'KT' && p.name === '스기모트');
  assert.equal(sugimoto?.rosterTier, '해외이적');
}

function testRealistic2027FaMarketCalibration() {
  const career = createNewCareer({ teamId: 'LG', gmName: 'FA시세검증', seed: 20271210 });
  const findPlayer = (name: string) =>
    Object.values(career.players).find((p) => p.name === name && p.rosterTier !== '은퇴')!;

  // 공식 체결 완료 대형 FA: 원태일(삼성 4년 195억) · 구자우(SSG 8년 308억) 소속·계약 확인
  const wonPlayer = findPlayer('원태일');
  assert.equal(wonPlayer.teamId, '삼성', '원태일 must be signed to 삼성');
  assert.equal(wonPlayer.rosterTier, '1군', '원태일 must be active on 삼성 1군');
  assert.equal(wonPlayer.contract.status, '확정');
  assert.equal(wonPlayer.contract.years, 4);
  assert.equal(wonPlayer.contract.totalValue, 195);
  assert.equal(wonPlayer.contract.signingBonus, 100);
  assert.equal(wonPlayer.contract.annualSalary, 20);
  assert.equal(wonPlayer.contract.endSeason, 2030);

  const guPlayer = findPlayer('구자우');
  assert.equal(guPlayer.teamId, 'SSG', '구자우 must be transferred to SSG');
  assert.equal(guPlayer.rosterTier, '1군', '구자우 must be active on SSG 1군');
  assert.equal(guPlayer.contract.status, '확정');
  assert.equal(guPlayer.contract.years, 8);
  assert.equal(guPlayer.contract.totalValue, 308);
  assert.equal(guPlayer.contract.signingBonus, 150);
  assert.equal(guPlayer.contract.annualSalary, 16.13);
  assert.equal(guPlayer.contract.endSeason, 2034);
  assert.ok(
    career.teams['SSG'].lineupOrder.includes(guPlayer.id),
    '구자우 must start in SSG 2027 opening lineup'
  );
  assert.ok(
    career.teams['삼성'].rotationOrder.includes(wonPlayer.id),
    '원태일 must start in 삼성 2027 rotation'
  );

  // FA 시세 평가 공식 자체 검증 (원태일·성태훈급 초특급 및 홍창규·박동완·최지현·김태국)
  const gu = evaluateFaGradeAndComp(career, guPlayer);
  assert.equal(gu.fairYears, 8, '구자우 must project 8-year franchise FA deal');
  assert.ok(
    gu.fairTotalBillion >= 260 && gu.fairTotalBillion <= 335,
    `구자우 8년 FA 시세는 초특급 대형 계약 범위여야 함 (got ${gu.fairTotalBillion}억)`
  );

  const won = evaluateFaGradeAndComp(career, wonPlayer);
  assert.equal(won.fairYears, 4, '원태일 must project 4-year high-AAV prime ace FA deal');
  assert.ok(
    won.fairTotalBillion >= 180 && won.fairTotalBillion <= 210,
    `원태일 4년 FA 시세는 현실 195억 근접해야 함 (got ${won.fairTotalBillion}억)`
  );

  const hong = evaluateFaGradeAndComp(career, findPlayer('홍창규'));
  assert.ok(
    hong.fairYears >= 4 && hong.fairTotalBillion >= 58 && hong.fairTotalBillion <= 80,
    `홍창규 FA 시세 현실화 확인 (got ${hong.fairYears}년 ${hong.fairTotalBillion}억)`
  );

  const pdw = evaluateFaGradeAndComp(career, findPlayer('박동완'));
  assert.ok(
    pdw.fairYears >= 3 && pdw.fairTotalBillion >= 44 && pdw.fairTotalBillion <= 66,
    `박동완 FA 시세 현실화 확인 (got ${pdw.fairYears}년 ${pdw.fairTotalBillion}억)`
  );

  const choi = evaluateFaGradeAndComp(career, findPlayer('최지현'));
  assert.ok(
    choi.fairYears === 4 && choi.fairTotalBillion >= 52 && choi.fairTotalBillion <= 74,
    `최지현 4년 FA 시세는 현대 KBO 주전 시세(약 60억대)에 근접해야 함 (got ${choi.fairYears}년 ${choi.fairTotalBillion}억)`
  );

  const ktg = evaluateFaGradeAndComp(career, findPlayer('김태국'));
  assert.ok(
    ktg.fairYears === 3 && ktg.fairTotalBillion >= 17 && ktg.fairTotalBillion <= 28,
    `김태국 3년 FA 시세는 현대 KBO 베테랑 포수 시세(약 21억대)에 근접해야 함 (got ${ktg.fairYears}년 ${ktg.fairTotalBillion}억)`
  );
}

function testAuditBugfixRegressions() {
  // 1) SSG 다년 계약 외국인(페드라 아빌로 2년 $3.1M) 연간 상한 합산 & 재계약 연평균 기준 검증
  const ssg = createNewCareer({ teamId: 'SSG', seed: 202708, difficulty: '어려움', skipPreGameEditor: true });
  assert.ok(
    ssg.transactionLogs[0]?.summary.includes('스탠다드'),
    `신규 취임 로그에 변경된 난이도 라벨(스탠다드)이 표시되어야 함: ${ssg.transactionLogs[0]?.summary}`
  );
  const rich = Object.values(ssg.players).find((p) => p.teamId === 'SSG' && p.name === '라이안 리차드센');
  const hinds = Object.values(ssg.players).find((p) => p.teamId === 'SSG' && p.name === '리즈 하인스');
  const avila = Object.values(ssg.players).find((p) => p.teamId === 'SSG' && p.name === '페드라 아빌로');
  assert.ok(rich && hinds && avila, 'SSG 3 foreigns must exist');

  const spCand = (ssg.virtualForeignMarket ?? []).find(
    (c) => c.category === '외국인' && c.role === '투수'
  );
  assert.ok(spCand, 'Virtual foreign pitcher candidate must exist');
  const replaced = signForeignCandidate(ssg, { ...spCand, suggestedTotalUsd: 1_000_000, suggestedSalaryUsd: 800_000, suggestedSigningBonusUsd: 200_000 }, rich.id);
  assert.ok(replaced.nextCareer, 'SSG must be able to replace Richardson with $1M SP without Avila 2yr total blocking cap');

  const ssgOff = structuredClone(ssg);
  ssgOff.phase = 'OFFSEASON';
  const renewHinds = renewForeignPlayerContract(ssgOff, hinds.id);
  assert.ok(renewHinds.nextCareer, 'SSG must be able to renew Hinds in offseason');

  const avilaSlump = structuredClone(avila);
  avilaSlump.stats = {
    ...(avilaSlump.stats as PitcherStats),
    G: 20,
    GS: 20,
    outs: 300,
    ER: 70,
    H: 130,
    BB: 55,
    SO: 65,
  };
  const avilaQuote = quoteForeignPlayerRenewal(ssgOff, avilaSlump);
  assert.ok(
    avilaQuote.suggestedTotalUsd < 1_550_000,
    `아빌로 부진 재계약 견적은 연평균($1.55M) 기준 할인되어야 함 (got $${avilaQuote.suggestedTotalUsd})`
  );

  // 2) 가상 외국인 포트레이트: 사진 대신 구단 유니폼 기본 실루엣 표시 (배정 데이터는 보존) 및 병역 ('해당 없음') 확인
  const vVirtualForeign = ssg.players['vfor-2027-NC-SP1'];
  assert.ok(vVirtualForeign, 'Virtual foreign Bennett (NC) must exist');
  assert.equal(vVirtualForeign.militaryStatus, '해당 없음', 'Foreign militaryStatus must be 해당 없음');
  const santanaPortrait = resolvePlayerPortraitSync(vVirtualForeign);
  // 가상 리그 전환(2026-12-18): 기본 게임에 번들 사진을 넣지 않으므로 실루엣 프로필도 허용
  assert.ok(
    santanaPortrait.src.includes('/portraits/virtual-team/nc/') || santanaPortrait.sourceType === 'silhouette',
    `NC virtual foreigner must show club photo or silhouette, got ${santanaPortrait.src.slice(0, 60)}`
  );
  assert.ok(vVirtualForeign.licensedPhotoUrl?.includes('/portraits/virtual/'), 'virtual portrait assignment data must be preserved');
  // 가상 신인 프로필 경로는 숨김 대상 아님 (외국인·아시아쿼터만)
  assert.equal(isVirtualForeignPortraitUrl('/portraits/virtual/rookies/lg/lg_1.png'), false);
  assert.equal(isVirtualForeignPortraitUrl('/portraits/virtual/japan/jp_1.png'), true);
  // 울산 전용 사진이 없는 울산 출신 선수(시즌 이적 영입 · 드래프트 지명)는 동명이인 사진 대신 실루엣
  const photoHolder = Object.values(ssg.players).find((x) => resolvePlayerPortraitSync(x).sourceType === 'licensed_real' && !x.licensedPhotoUrl);
  // 가상 리그 전환(2026-12-18): 번들 실존 사진을 뺐으므로 사진 등록 선수가 없으면 이 확인은 건너뜀
  if (photoHolder) {
  const fromUlsan = { ...photoHolder!, id: `kbo-from-ulsan-uw-test-${ssg.season}`, permanentId: undefined, kboOfficialId: undefined, v18SourceId: undefined };
  assert.equal(resolvePlayerPortraitSync(fromUlsan).sourceType, 'silhouette', 'Ulsan transfer without an Ulsan photo must not borrow another photo');
  const draftedUlsan = {
    ...photoHolder!,
    rookieInfo: { ...(photoHolder!.rookieInfo ?? {}), school: '울산 웨일즈 (드래프트 참가)' } as never,
  };
  assert.equal(resolvePlayerPortraitSync(draftedUlsan).sourceType, 'silhouette', 'Ulsan draftee without an Ulsan photo must not borrow another photo');
  assert.equal(resolvePlayerPortraitSync(photoHolder!).sourceType, 'licensed_real', 'ordinary real player photo kept');
  }
  // 구단 합류 가상 외국인: 사진 준비 구단(삼성 등)은 구단 유니폼 사진, 같은 구단·국적 중복 없음, 이적 시 새 구단 사진, FA는 실루엣
  // 가상 리그 전환(2026-12-18): 번들 사진(public/portraits)을 저장소 밖으로 옮긴 경우 사진 확인은 건너뜀
  if (existsSync('public/portraits')) {
  const vt = createNewCareer({ teamId: 'LG', gmName: '구단사진테스트', seed: 7 });
  const vtVirtual = Object.values(vt.players).filter(
    (x) => (x.category === '외국인' || x.category === '아시아쿼터') && x.licensedPhotoUrl?.includes('/portraits/virtual/')
  );
  assert.ok(vtVirtual.length >= 2, 'need virtual foreign players');
  const [va, vb] = vtVirtual;
  va.teamId = '삼성'; va.nationality = '미국'; va.rosterTier = '1군';
  vb.teamId = '삼성'; vb.nationality = '미국'; vb.rosterTier = '2군';
  syncVirtualForeignTeamPortraitsInPlace(vt);
  const srcA = resolvePlayerPortraitSync(va).src;
  const srcB = resolvePlayerPortraitSync(vb).src;
  assert.ok(srcA.includes('/portraits/virtual-team/samsung/us_'), `samsung photo expected, got ${srcA.slice(0, 60)}`);
  assert.ok(srcB.includes('/portraits/virtual-team/samsung/us_'));
  assert.notEqual(srcA, srcB, 'same-team virtual foreigners must not share a photo');
  vb.teamId = '한화';
  assert.ok(resolvePlayerPortraitSync(vb).src.includes('/portraits/virtual-team/hanwha/us_'), 'traded player shows new club photo immediately');
  vb.teamId = 'SSG';
  syncVirtualForeignTeamPortraitsInPlace(vt);
  assert.ok(resolvePlayerPortraitSync(vb).src.includes('/portraits/virtual-team/ssg/us_'), 'SSG virtual foreigner must show club photo');
  // 예전에 사진이 없어 빈 값으로 저장된 세이브도 새 사진으로 재배정
  vb.virtualTeamPortrait = { teamId: 'SSG', url: '' };
  syncVirtualForeignTeamPortraitsInPlace(vt);
  assert.ok(vb.virtualTeamPortrait?.url.includes('/portraits/virtual-team/ssg/us_'), 'empty legacy assignment must be refilled');
  vb.teamId = 'LG'; vb.nationality = '도미니카공화국';
  syncVirtualForeignTeamPortraitsInPlace(vt);
  assert.ok(resolvePlayerPortraitSync(vb).src.includes('/portraits/virtual-team/lg/do_'), 'LG Dominican virtual foreigner shows club photo');
  // 구단·국적별 등록 사진 수와 실제 파일이 정확히 일치하고, 국가대표 유니폼 사진은 남아 있지 않아야 함
  const registered = TEAM_IDS.flatMap((tid) =>
    (['일본', '대만', '호주', '미국', '도미니카', '베네수엘라', '쿠바'] as const).flatMap((n) => getVirtualTeamPortraitPool(tid, n))
  );
  for (const u of registered) assert.ok(existsSync(`public${u}`), `missing portrait file ${u}`);
  const fileCount = readdirSync('public/portraits/virtual-team').reduce(
    (sum, d) => sum + readdirSync(`public/portraits/virtual-team/${d}`).length, 0
  );
  assert.equal(registered.length, fileCount, 'every club portrait file must be registered');
  assert.deepEqual(readdirSync('public/portraits/virtual'), ['rookies'], 'national-team uniform photos must be removed');
  va.rosterTier = 'FA';
  syncVirtualForeignTeamPortraitsInPlace(vt);
  assert.equal(resolvePlayerPortraitSync(va).sourceType, 'silhouette', 'FA virtual foreigner keeps silhouette');
  assert.equal(va.virtualTeamPortrait, undefined, 'assignment released when leaving club');
  }

  // 3) 구버전(v49 -> v50) 세이브 마이그레이션 후 1군 28명·정식 68명·영구결번·재수화 검증
  const mockStorage = new MockLocalStorage(50 * 1024 * 1024);
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage?: Storage }).localStorage = mockStorage;
  try {
    __resetStorageMemoryCacheForTests();
    const legacyV49 = structuredClone(ssg);
    legacyV49.careerId = 'manual_slot__regression_v49';
    legacyV49.databaseVersion = 'v49_2027_won_taein_koo_jawook_fa_signed';
    for (const id of Object.keys(legacyV49.players)) {
      if (id.startsWith('vfor-2027-') || id === '2027-SS-MATA') delete legacyV49.players[id];
    }
    // 구 세이브에 존재하던 삼성 가상 외국인(vfor-2027-SS-SP1)을 시뮬레이션해 v59 마이그레이션 교체 검증
    const ssSampleSp = structuredClone(ssg.players['2027-SS-MATA']);
    ssSampleSp.id = 'vfor-2027-SS-SP1';
    ssSampleSp.v18SourceId = 'vfor-2027-SS-SP1';
    ssSampleSp.name = '브랜둔 켈렌';
    ssSampleSp.originType = 'virtual';
    legacyV49.players['vfor-2027-SS-SP1'] = ssSampleSp;
    legacyV49.teams['삼성'].rotationOrder.push('vfor-2027-SS-SP1');
    for (const tid of TEAM_IDS) {
      const ts = legacyV49.teams[tid];
      ts.rotationOrder = ts.rotationOrder.filter((id) => Boolean(legacyV49.players[id]));
      ts.bullpenOrder = ts.bullpenOrder.filter((id) => Boolean(legacyV49.players[id]));
      ts.lineupOrder = ts.lineupOrder.filter((id) => Boolean(legacyV49.players[id]));
      ts.benchOrder = ts.benchOrder.filter((id) => Boolean(legacyV49.players[id]));
    }
    saveManualCareer(legacyV49);
    const loadedV50Raw = loadCareerById(legacyV49.careerId);
    assert.ok(loadedV50Raw, 'Migrated v49 save must load');
    const loadedV50: CareerSave = loadedV50Raw;
    assert.equal(loadedV50.databaseVersion, 'v62_2027_fa_service_time');
    assert.equal(loadedV50.players['vfor-2027-SS-SP1'], undefined, 'Migrated save must not keep Samsung virtual foreigner');
    assert.equal(loadedV50.players['2027-SS-MATA']?.name, '브라이언 마타', 'Migrated save must include Bryan Mata on Samsung');
    for (const tid of ['삼성', 'KT', '두산', 'NC'] as const) {
      const ts = loadedV50.teams[tid];
      const active1 = Object.values(loadedV50.players).filter((p) => p.teamId === tid && p.rosterTier === '1군');
      const official = Object.values(loadedV50.players).filter(
        (p) => p.teamId === tid && (p.rosterTier === '1군' || p.rosterTier === '2군')
      );
      assert.equal(active1.length, 28, `${tid} migrated 1군 must be exact 28 (got ${active1.length})`);
      assert.ok(official.length <= 68, `${tid} migrated official cap <= 68 (got ${official.length})`);
      assert.equal(ts.rotationOrder.length, 5);
      assert.equal(ts.bullpenOrder.length, 8);
      assert.equal(ts.lineupOrder.length, 9);
      assert.equal(ts.benchOrder.length, 6);
      const retired = new Set(REAL_KBO_RETIRED_NUMBERS[tid] ?? []);
      for (const pl of active1) {
        if (typeof pl.uniformNumber === 'number') {
          assert.ok(!retired.has(pl.uniformNumber), `${tid} ${pl.name} must not wear retired #${pl.uniformNumber}`);
        }
      }
    }
    const migratedVirtual = loadedV50.players['vfor-2027-NC-SP1'];
    assert.ok(migratedVirtual?.permanentId, 'Newly migrated virtual foreign must receive permanentId immediately');
    assert.ok(migratedVirtual?.agent, 'Newly migrated virtual foreign must receive deep-franchise agent immediately');

    // 4) 손상된 JSON 임포트 차단 검증
    assert.throws(
      () =>
        importCareerJson(
          JSON.stringify({
            playerTeamId: 'FAKE_TEAM',
            players: {},
            teams: { FAKE_TEAM: {} },
            season: 2027,
            gamesLedger: [],
            schedule: [],
          })
        ),
      /올바른 KPB GM 세이브 JSON 형식이 아닙니다/
    );

    // 5) 유효하지 않은 난이도 키 안전 보정 검증
    const badDiff = structuredClone(ssg);
    (badDiff as { difficulty?: string }).difficulty = '존재하지않는난이도';
    ensureDeepFranchiseState(badDiff);
    assert.equal(badDiff.difficulty, '어려움', 'Invalid difficulty key must normalize to 어려움');
  } finally {
    __resetStorageMemoryCacheForTests();
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
  }
}

function testBalancePatchFranchiseTradeAndInvestments() {
  // (1) 내 구단 프랜차이즈 스타: 단장 결단(ownerInitiated) 시 트레이드 가능, AI 측 자동 제안 게이트는 기존 보호 유지
  const career = createNewCareer({ teamId: 'LG', gmName: '밸런스테스터', seed: 4411 });
  const star = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.category === '국내'
  )!;
  assert.ok(star, 'LG 1군 국내 선수 필요');
  star.franchiseIndex = 99;
  star.isOneClubMan = true;
  star.clubTenureSeasons = 14;
  star.ability = Math.max(star.ability, 84);
  const aiGate = evaluateLegendTradeAvailability(career, star);
  const ownGate = evaluateLegendTradeAvailability(career, star, { ownerInitiated: true });
  if (aiGate.isLegend) {
    assert.equal(aiGate.available, false, 'AI 자동 제안 관점에서는 기존처럼 보호');
    assert.equal(ownGate.available, true, '단장 직접 트레이드는 허용');
  }
  // 타 구단 레전드는 ownerInitiated 여도 보호
  const rival = Object.values(career.players).find(
    (p) => p.teamId !== 'LG' && evaluateLegendTradeAvailability(career, p).isLegend && !evaluateLegendTradeAvailability(career, p).available
  );
  if (rival) {
    assert.equal(evaluateLegendTradeAvailability(career, rival, { ownerInitiated: true }).available, false);
  }

  // (2) 이적 요청 후 2군 대기 선수도 1군 주전급 시장가 하한선 유지
  const reqP = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.ability >= 78 && !p.injury
  );
  if (reqP) {
    const before = evaluatePlayerTradeValuationDetailed(career, reqP).skillMarketIndex;
    reqP.rosterTier = '2군';
    const demoted = evaluatePlayerTradeValuationDetailed(career, reqP).skillMarketIndex;
    reqP.tradeRequested = true;
    const requested = evaluatePlayerTradeValuationDetailed(career, reqP).skillMarketIndex;
    assert.ok(requested >= Math.min(before, 58), `이적 요청 선수 시장가 하한 유지 (${before} → ${demoted} → ${requested})`);
  }

  // (3) 시즌 단위 구단 투자 프로그램: 결제·차액·효과·갱신
  career.finances.cashBalanceBillion = 200;
  const r1 = setClubInvestmentLevel(career, 'FAN_SERVICE', 2);
  assert.equal(r1.chargedBillion, 28);
  assert.equal(r1.nextCareer.finances.cashBalanceBillion, 172);
  const r2 = setClubInvestmentLevel(r1.nextCareer, 'FAN_SERVICE', 3);
  assert.equal(r2.chargedBillion, 22, '같은 시즌 상향은 차액만 결제');
  const r3 = setClubInvestmentLevel(r2.nextCareer, 'FAN_SERVICE', 1);
  assert.equal(r3.chargedBillion, 0, '하향은 환불·추가결제 없음');
  assert.throws(() => setClubInvestmentLevel({ ...r3.nextCareer, finances: { ...r3.nextCareer.finances, cashBalanceBillion: 1 } }, 'MEDICAL_PLUS', 3));
  const c3 = r3.nextCareer;
  const fanBefore = c3.teams.LG.fanSentiment ?? 65;
  applyClubInvestmentPeriodicEffectsInPlace(c3, new SeededRng(1), `${c3.season}-05-01`);
  assert.equal(c3.teams.LG.fanSentiment, Math.min(100, fanBefore + 1));
  const cashBeforeRenew = c3.finances.cashBalanceBillion ?? 0;
  renewClubInvestmentsForSeasonInPlace(c3, c3.season + 1);
  assert.equal(c3.finances.cashBalanceBillion, Number((cashBeforeRenew - 12).toFixed(2)), '새 시즌 Lv.1 회비 자동 갱신');
  c3.finances.cashBalanceBillion = 0;
  renewClubInvestmentsForSeasonInPlace(c3, c3.season + 2);
  assert.equal(c3.clubInvestments?.levels.FAN_SERVICE, 0, '현금 부족 시 투자 자동 중단');
}

function testSeasonBudgetNoCarryOver() {
  const career = createNewCareer({ teamId: 'LG', gmName: '예산테스터', seed: 5151 });
  ensureClubFinancesInPlace(career);
  // 기존 세이브: 수백억 누적 현금 + 미지급 의무 → 다음 시즌 전환 시 예산제로 전환
  career.finances.cashBalanceBillion = 900;
  career.finances.seasonRevenueBillion = 320;
  career.finances.seasonExpenseBillion = 300;
  const obligationsBefore = career.finances.obligations.length;
  const playerCountBefore = Object.keys(career.players).length;
  career.clubFinances!.삼성!.cashBalanceBillion = 640;
  career.clubFinances!.키움!.cashBalanceBillion = -60;
  const ranking = [...TEAM_IDS].filter((t) => t !== '신생');
  let season = career.season;
  for (let i = 0; i < 4; i++) {
    const rec = settleAndAllocateSeasonBudgetsInPlace(career, season, season + 1, ranking, ranking[0]);
    assert.ok(rec, '사용자 예산 기록 생성');
    // 재호출 시 동일 시즌 중복 처리 없음 (현금·예산 불변)
    const cashAfter: number | null = career.finances.cashBalanceBillion;
    assert.equal(settleAndAllocateSeasonBudgetsInPlace(career, season, season + 1, ranking, ranking[0]), null);
    assert.equal(career.finances.cashBalanceBillion, cashAfter, '중복 차감/지급 없음');
    assert.ok((career.finances.cashBalanceBillion ?? 0) <= SEASON_BUDGET_MAX_BILLION + 60, `누적 현금 이월 없음 (${career.finances.cashBalanceBillion})`);
    for (const tid of ranking) {
      if (tid === 'LG') continue;
      const snap = career.clubFinances![tid]!;
      assert.ok(snap.cashBalanceBillion <= SEASON_BUDGET_MAX_BILLION + 60, `${tid} AI 현금 이월 없음`);
      assert.ok(snap.cashBalanceBillion > 0, `${tid} 새 예산 배정`);
    }
    // 우승(1위)해도 전년 대비 증액 폭 제한 (계약 부담 보전분 제외)
    assert.ok(rec!.budgetBillion - rec!.parentTopUpBillion <= rec!.prevBudgetBillion * 1.08 + 0.2, '변동 폭 제한');
    // 시즌 중 수입이 쌓여도 다음 전환 시 이월되지 않음
    career.finances.cashBalanceBillion = (career.finances.cashBalanceBillion ?? 0) + 250;
    career.clubFinances!.삼성!.cashBalanceBillion += 250;
    season++;
  }
  assert.equal(career.finances.obligations.length, obligationsBefore, '미지급 의무 보존');
  assert.equal(Object.keys(career.players).length, playerCountBefore, '선수 데이터 보존');
  assert.ok((career.seasonBudgetLedger ?? []).length > 0);
  assert.notEqual(getAiDiscretionaryBudgetBillion(career, '삼성'), null);
  assert.equal(getAiDiscretionaryBudgetBillion(career, 'LG'), null, '사용자 구단은 AI 재량 예산 대상 아님');
}
/**
 * 13. 시즌 중 트레이드 영입 1군 선수가 '제외'(gameDayActive=false)로 고착되지 않는지 검증
 * - 출장 28명이 가득 찬 상태에서 영입해도 같은 역할 비주전 1명과 교체되어 바로 출장 가능
 * - 이미 '제외'로 고착된 기존 세이브도 출장 버튼 한 번으로 교체 출장
 * - 2군 강등 후 재콜업해도 출장 명단에 포함
 * - 어떤 경우에도 당일 출장 인원은 28명을 넘지 않음
 */
function testTradedInPlayerGameDayActiveSwap() {
  let career = createNewCareer({ teamId: 'LG', gmName: '출장교체테스트', seed: 77 });
  career.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 3; i++) career = simulateNextRegularGame(career).nextCareer;
  const me = career.playerTeamId;
  const first = (c: CareerSave) =>
    Object.values(c.players).filter((p) => p.teamId === me && p.rosterTier === '1군');
  const activeCount = (c: CareerSave) => first(c).filter((p) => p.gameDayActive).length;

  // 출장 정원을 가득 채운 상태로 맞춤 (경기 중 무작위 부상은 검증 대상이 아니므로 해제)
  for (const p of first(career)) {
    p.injury = null;
    if (activeCount(career) >= 28) break;
    if (!p.gameDayActive && !p.injury) p.gameDayActive = true;
  }
  assert.equal(activeCount(career), 28, '사전 조건: 출장 28명 가득 참');

  // KBO 트레이드 규정(신규 FA 1년 제한 등)을 통과하는 1:1 투수 트레이드 조합을 찾음
  const theirCands = Object.values(career.players)
    .filter((p) => p.teamId === 'KT' && p.rosterTier === '1군' && p.role === '투수' && p.pitchRole !== '선발' && !p.injury)
    .sort((a, b) => a.ability - b.ability);
  const myCands = Object.values(career.players)
    .filter((p) => p.teamId === me && p.rosterTier === '2군' && p.role === '투수' && p.category === '국내')
    .sort((a, b) => b.ability - a.ability);
  let traded: CareerSave | null = null;
  let acquiredId = '';
  outer: for (const theirP of theirCands) {
    for (const myGive of myCands.slice(0, 5)) {
      try {
        traded = executeTradeProposal(career, 'KT', [myGive.id], [theirP.id], 0, null, true).nextCareer;
        acquiredId = theirP.id;
        break outer;
      } catch {
        // 규정상 불가 조합은 건너뜀
      }
    }
  }
  assert.ok(traded && acquiredId, '규정을 통과하는 트레이드 대상 투수가 있어야 합니다');
  career = traded!;
  const acquired = career.players[acquiredId];
  assert.equal(acquired.rosterTier, '1군');
  assert.equal(acquired.gameDayActive, true, '영입한 1군 투수는 바로 출장 가능해야 합니다');
  assert.ok(activeCount(career) <= 28, '트레이드 후에도 출장 28명 상한 유지');

  // 기존 세이브처럼 '제외'로 고착된 상태 → 출장 버튼으로 교체 출장
  const stuck = structuredClone(career);
  stuck.players[acquired.id].gameDayActive = false;
  const benchFill = first(stuck).find((p) => !p.gameDayActive && p.id !== acquired.id && !p.injury);
  if (benchFill) stuck.players[benchFill.id].gameDayActive = true;
  const fixed = updateRosterPlacement(stuck, acquired.id, { gameDayActive: true });
  assert.equal(fixed.players[acquired.id].gameDayActive, true, '고착된 선수도 출장 버튼으로 출장 전환');
  assert.ok(activeCount(fixed) <= 28, '출장 전환 후에도 28명 상한 유지');

  // 2군 강등 후 재콜업
  const recalled = callUpPlayer(demotePlayer(career, acquired.id), acquired.id);
  assert.equal(recalled.players[acquired.id].gameDayActive, true, '재콜업 선수도 출장 명단 포함');
  assert.ok(activeCount(recalled) <= 28, '재콜업 후에도 28명 상한 유지');

  // 기존 세이브처럼 이미 출장 29명(정원 초과)인 상태에서도 강등 후 재콜업하면 출장 가능해야 함
  const over = structuredClone(career);
  over.players[acquired.id].gameDayActive = false;
  for (const p of first(over)) {
    if (activeCount(over) >= 29) break;
    if (!p.gameDayActive && !p.injury && p.id !== acquired.id) p.gameDayActive = true;
  }
  const overRecalled = callUpPlayer(demotePlayer(over, acquired.id), acquired.id);
  assert.equal(overRecalled.players[acquired.id].gameDayActive, true, '정원 초과 세이브에서도 재콜업 선수 출장');
  assert.ok(activeCount(overRecalled) <= 28, '정원 초과 상태가 28명 이하로 정리됨');
  const overFixed = updateRosterPlacement(over, acquired.id, { gameDayActive: true });
  assert.equal(overFixed.players[acquired.id].gameDayActive, true, '정원 초과 세이브에서도 출장 버튼으로 출장');
  assert.ok(activeCount(overFixed) <= 28);

  // 부상 회복 선수는 출장 정원(28)을 넘기지 않고 복귀 (비주전 1명과 교체)
  const heal = structuredClone(career);
  const healTarget = first(heal).find((p) => p.gameDayActive && p.role === '타자' && !heal.teams[me].lineupOrder.includes(p.id))!;
  healTarget.injury = { type: '햄스트링', severity: '경미', daysRemaining: 1, occurredDate: '2027-04-01' } as never;
  healTarget.gameDayActive = false;
  const filler = first(heal).find((p) => !p.gameDayActive && !p.injury && p.id !== healTarget.id);
  if (filler) filler.gameDayActive = true;
  assert.equal(activeCount(heal), 28);
  restoreHealedPlayerGameDayActiveInPlace(heal, healTarget.id);
  assert.equal(heal.players[healTarget.id].gameDayActive, true, '회복 선수는 바로 출장');
  assert.equal(activeCount(heal), 28, '회복 복귀 후에도 출장 28명 유지');
}

function testGmInaugurationChoices() {
  const c = createNewCareer({ teamId: 'KIA', gmName: '취임검증', seed: 1501 });
  const trust0 = c.ownerEval?.ownerTrust ?? 0;
  const fan0 = c.teams.KIA.fanSentiment ?? 65;
  const news0 = c.newsFeed?.length ?? 0;
  const otherTeamMorale = Object.values(c.players).filter((p) => p.teamId !== 'KIA').map((p) => `${p.id}:${p.morale}`);

  // 선택 없이 건너뛰면 아무것도 바뀌지 않음
  assert.equal(applyGmInaugurationChoicesInPlace(c, {}), false);
  assert.equal(Boolean(c.gmInauguration), false);

  // 잘못된 선택지 id는 무시
  assert.equal(applyGmInaugurationChoicesInPlace(c, { vision: 'unknown' }), false);

  assert.equal(
    applyGmInaugurationChoicesInPlace(c, { vision: 'win-now', contract: 'performance', firstTask: 'team-meeting' }),
    true
  );
  assert.equal(c.gmInauguration?.title, '승부사 단장');
  assert.deepEqual(c.gmInauguration?.answers, { vision: 'win-now', contract: 'performance', firstTask: 'team-meeting' });
  assert.equal(c.newsFeed?.length, news0 + 1);
  assert.ok(c.newsFeed?.[0].headline.includes('승부사 단장'));
  if (c.ownerEval) assert.equal(c.ownerEval.ownerTrust, Math.min(100, trust0 + 6));
  assert.equal(c.teams.KIA.fanSentiment, Math.min(100, fan0 + 2));
  // 사기 상승은 1군 최대 8명만, 다른 구단은 그대로
  assert.deepEqual(
    Object.values(c.players).filter((p) => p.teamId !== 'KIA').map((p) => `${p.id}:${p.morale}`),
    otherTeamMorale
  );

  // 1회만 반영
  const snapshot = JSON.stringify({ t: c.ownerEval?.ownerTrust, f: c.teams.KIA.fanSentiment, n: c.newsFeed?.length });
  assert.equal(applyGmInaugurationChoicesInPlace(c, { vision: 'fans' }), false);
  assert.equal(JSON.stringify({ t: c.ownerEval?.ownerTrust, f: c.teams.KIA.fanSentiment, n: c.newsFeed?.length }), snapshot);

  // 칭호 조합
  assert.equal(resolveGmInaugurationTitle({ vision: 'youth', contract: 'long-term' }), '왕조 설계자');
  assert.equal(resolveGmInaugurationTitle({ firstTask: 'team-meeting' }), '현장형 단장');
  assert.equal(resolveGmInaugurationTitle({}), '신임 단장');
}

function testReserveExclusionsAndLateFaSignings() {
  const findDomestic = (c: CareerSave, n: string) =>
    Object.values(c.players).find((p) => p.name === n && p.category === '국내')!;
  const inAnyOrder = (c: CareerSave, pid: string) =>
    Object.values(c.teams).some((t) => [...t.lineupOrder, ...t.benchOrder, ...t.rotationOrder, ...t.bullpenOrder].includes(pid));

  const fresh = createNewCareer({ teamId: 'LG', gmName: 'v53검증', seed: 5301 });
  assert.equal(fresh.databaseVersion, 'v62_2027_fa_service_time');
  // 백정훈: 보류 제외 뒤 2026-12-18 현역 은퇴 발표 / 함덕준: 보류 제외 뒤 2026-12-14 키움 입단 발표
  const bjhFresh = findDomestic(fresh, '백정훈');
  assert.equal(bjhFresh.rosterTier, '은퇴');
  assert.equal(inAnyOrder(fresh, bjhFresh.id), false);
  const hdjFresh = findDomestic(fresh, '함덕준');
  assert.equal(hdjFresh.teamId, '키움');
  assert.ok(['1군', '2군'].includes(hdjFresh.rosterTier), hdjFresh.rosterTier);
  // 손아석: 두산 방출 뒤 NC와 1년 5,000만 원 계약 (2026-10-28 발표)
  const sasFresh = findDomestic(fresh, '손아석');
  assert.equal(sasFresh.teamId, 'NC');
  assert.ok(['1군', '2군'].includes(sasFresh.rosterTier), sasFresh.rosterTier);
  assert.equal(sasFresh.contract.annualSalary, 0.5);
  // 이전 패치에서 두산 자유계약으로 풀린 세이브 → NC로 정정, 이미 다른 구단과 계약했으면 유지
  for (const signed of [false, true]) {
    const wrong = structuredClone(fresh);
    wrong.gamesPlayed = 20;
    const s = findDomestic(wrong, '손아석');
    for (const t of Object.values(wrong.teams)) {
      t.lineupOrder = t.lineupOrder.filter((id) => id !== s.id);
      t.benchOrder = t.benchOrder.filter((id) => id !== s.id);
    }
    s.teamId = signed ? 'KT' : '두산';
    s.formerTeamId = '두산';
    s.rosterTier = signed ? '2군' : 'FA';
    s.releaseDate = '2026-11-30';
    s.contract.yearsRemaining = 0;
    sanitizeCareerOvrPotInPlace(wrong);
    const after = findDomestic(wrong, '손아석');
    assert.equal(after.teamId, signed ? 'KT' : 'NC');
    assert.equal(after.rosterTier, '2군');
    if (!signed) assert.equal(after.contract.yearsRemaining, 1);
    const ncOfficial = Object.values(wrong.players).filter((p) => p.teamId === 'NC' && ['1군', '2군'].includes(p.rosterTier));
    assert.ok(ncOfficial.length <= 68);
  }
  const kms = findDomestic(fresh, '김민승');
  assert.equal(kms.rosterTier, '은퇴', '김민승 retired (2026-10-02) and became a Lotte coach, not a free agent');
  assert.equal(inAnyOrder(fresh, kms.id), false);
  assert.equal(fresh.coaches.롯데.find((c) => c.role === '수비코치')?.name, '김민승');
  assert.equal(fresh.coaches.NC.find((c) => c.role === '투수코치')?.name, '이용호', 'NC 1군 투수코치 is 이용호 since 2026-05');
  assert.equal(fresh.coaches.NC.find((c) => c.role === 'QC코치')?.name, '김경탁', 'NC 투수 QC코치');
  assert.ok(!(fresh.faCoaches ?? []).some((c) => c.name === '이용호'));
  const ktg = findDomestic(fresh, '김태국');
  assert.equal(ktg.teamId, 'KIA');
  assert.equal(ktg.rosterTier, '1군');
  assert.equal(ktg.contract.totalValue, 25);
  assert.equal(ktg.isOneClubMan, false, '김태국 played for several clubs (not a one-club man)');
  const jbw = findDomestic(fresh, '전병욱');
  assert.equal(jbw.teamId, '삼성');
  assert.equal(jbw.contract.totalValue, 14);

  // 구버전(v52) 개막 전 세이브: 불러오면 같은 결과로 마이그레이션되어야 함
  const old = structuredClone(fresh);
  old.databaseVersion = 'v52_2027_hong_changki_contract_detail';
  const back = (n: string, team: TeamId) => {
    const p = findDomestic(old, n);
    p.teamId = team;
    p.rosterTier = '1군';
    p.formerTeamId = undefined;
    p.contract.status = '확정';
    p.contract.yearsRemaining = 1;
    old.teams[team].benchOrder.push(p.id);
  };
  back('백정훈', '삼성');
  back('손아석', 'NC');
  const ktgOld = findDomestic(old, '김태국');
  ktgOld.rosterTier = 'FA';
  ktgOld.contract.status = 'FA';
  ktgOld.contract.yearsRemaining = 0;
  old.teams.KIA.lineupOrder = old.teams.KIA.lineupOrder.filter((id) => id !== ktgOld.id);
  old.teams.KIA.benchOrder = old.teams.KIA.benchOrder.filter((id) => id !== ktgOld.id);
  sanitizeCareerOvrPotInPlace(old);
  assert.equal(old.databaseVersion, 'v62_2027_fa_service_time');
  assert.equal(findDomestic(old, '손아석').teamId, 'NC');
  for (const n of ['백정훈']) {
    const p = findDomestic(old, n);
    assert.equal(p.rosterTier, '은퇴', `${n} must be released and retired when an old pre-season save loads`);
    assert.equal(inAnyOrder(old, p.id), false, `${n} must be removed from the old club's orders`);
  }
  assert.equal(findDomestic(old, '김태국').rosterTier, '1군', '김태국 must be re-signed by KIA in an old pre-season save');

  // v53에서 김민승이 FA로 풀린 세이브 → v54에서 은퇴로 정정 (시즌 진행 중이어도 미계약이면 정정)
  const v53Save = structuredClone(fresh);
  v53Save.databaseVersion = 'v53_2027_reserve_exclusions_fa_signings';
  v53Save.gamesPlayed = 30;
  const kmsV53 = findDomestic(v53Save, '김민승');
  kmsV53.rosterTier = 'FA';
  kmsV53.releaseDate = '2026-11-30';
  const bjh = findDomestic(v53Save, '백정훈');
  bjh.rosterTier = '1군';
  bjh.teamId = 'KT'; // 시즌 중 다른 구단과 계약한 방출 선수는 v54가 건드리면 안 됨
  sanitizeCareerOvrPotInPlace(v53Save);
  assert.equal(findDomestic(v53Save, '김민승').rosterTier, '은퇴');
  assert.equal(findDomestic(v53Save, '백정훈').teamId, 'KT');
  assert.equal(findDomestic(v53Save, '백정훈').rosterTier, '1군');

  // 기존 세이브 NC 투수코치(김경탁) → 이용호 교체, 사용자 구단이 NC면 유지
  const legacyCoach = structuredClone(fresh);
  const ncPitch = legacyCoach.coaches.NC.findIndex((c) => c.role === '투수코치');
  legacyCoach.coaches.NC[ncPitch] = { ...legacyCoach.coaches.NC[ncPitch], name: '김경탁' };
  legacyCoach.faCoaches = [
    ...(legacyCoach.faCoaches ?? []).filter((c) => c.name !== '김경탁'),
    { ...(legacyCoach.faCoaches ?? [])[0], id: 'coach-fa-이용호', name: '이용호', role: '투수코치' },
  ];
  const userNc = structuredClone(legacyCoach);
  userNc.playerTeamId = 'NC';
  purgeVirtualCoachesAndBackfillRealInPlace(legacyCoach);
  assert.equal(legacyCoach.coaches.NC[ncPitch].name, '이용호');
  // 밀려난 김경탁는 FA 시장 또는 새 보직(QC코치)으로 이동
  assert.ok([...(legacyCoach.faCoaches ?? []), ...legacyCoach.coaches.NC].some((c) => c.name === '김경탁'));
  assert.ok(!(legacyCoach.faCoaches ?? []).some((c) => c.name === '이용호'));
  purgeVirtualCoachesAndBackfillRealInPlace(userNc);
  assert.equal(userNc.coaches.NC[ncPitch].name, '김경탁', "user's own club staff must not be changed");

  // v55: 보류선수 공시 명단에 있던 누락 선수 추가 (새 게임 + v54 세이브)
  const addedFresh = Object.values(fresh.players).filter((p) => p.id.startsWith('reserve2027-'));
  assert.equal(addedFresh.length, REAL_2027_RESERVE_ADDITIONS.length);
  assert.equal(fresh.players['reserve2027-NC-송명규']?.teamId, 'NC');
  for (const tid of Object.keys(fresh.teams) as TeamId[]) {
    const official = Object.values(fresh.players).filter(
      (p) => p.teamId === tid && (p.rosterTier === '1군' || p.rosterTier === '2군')
    ).length;
    assert.ok(official <= 68, `${tid} official roster must stay within 68 (got ${official})`);
  }
  // 박종현(KIA): 2007-10-05생 · 2026 7R 전체 70번 · 우투우타 (새 게임 + 추정값으로 저장된 세이브 정정, 에디터 수정값 유지)
  const PJH = 'reserve2027-KIA-박종현';
  const pjh = fresh.players[PJH];
  assert.deepEqual(
    [pjh.birthDate, pjh.birthYear, pjh.acquisitionInfo?.draftYear, pjh.throws, pjh.bats, pjh.rosterTier],
    ['2007-10-05', 2007, 2026, 'R', 'R', '2군'] // 군 복무 선수 반영으로 KIA 정식선수 정원에 자리가 생김
  );
  const wrongPjh = structuredClone(fresh);
  Object.assign(wrongPjh.players[PJH], { birthDate: null, birthYear: 2003, age: 24, bats: 'L', acquisitionInfo: { type: '육성선수', draftYear: 2021, label: '2021 육성선수 입단' } });
  const editedPjh = structuredClone(wrongPjh);
  editedPjh.editorOriginals = { ...(editedPjh.editorOriginals ?? {}), players: { [PJH]: structuredClone(editedPjh.players[PJH]) } } as typeof editedPjh.editorOriginals;
  sanitizeCareerOvrPotInPlace(wrongPjh);
  sanitizeCareerOvrPotInPlace(editedPjh);
  const fixedPjh = wrongPjh.players[PJH];
  assert.deepEqual([fixedPjh.birthDate, fixedPjh.age, fixedPjh.acquisitionInfo?.label, fixedPjh.bats], ['2007-10-05', pjh.age, '2026 7R 전체 70번', 'R']);
  assert.deepEqual([fixedPjh.ability, fixedPjh.potential, fixedPjh.rosterTier], [pjh.ability, pjh.potential, pjh.rosterTier]);
  assert.equal(editedPjh.players[PJH].birthYear, 2003, 'editor-modified player must be kept');

  // 추정 정보로 넣었던 선수 전원 KBO 공식 생년월일·투타 반영 + 기본 DB 생년월일 오류 정정 (세이브 포함 · 반복 실행 안전)
  for (const [id, bio] of Object.entries(VERIFIED_PLAYER_BIOS_BY_ID)) {
    const p = fresh.players[id];
    assert.ok(p, `${id} must exist in a new game`);
    assert.equal(p.birthDate, bio.birthDate, id);
    assert.equal(p.acquisitionInfo?.label, bio.acquisitionInfo.label, id);
    const hand = KBO_OFFICIAL_HANDEDNESS[id];
    if (hand) assert.deepEqual([p.throws, p.bats], [hand[0], hand[1]], id);
  }
  for (const [id, [wrong, right]] of Object.entries(BIRTH_DATE_CORRECTIONS_BY_ID)) {
    assert.equal(fresh.players[id]?.birthDate, right, id);
    wrongPjh.players[id].birthDate = wrong;
  }
  sanitizeCareerOvrPotInPlace(wrongPjh);
  sanitizeCareerOvrPotInPlace(wrongPjh);
  for (const [id, [, right]] of Object.entries(BIRTH_DATE_CORRECTIONS_BY_ID)) {
    assert.equal(wrongPjh.players[id].birthDate, right, id);
  }

  // 동명이인 사진 오매칭 차단: 본인 사진이 없으면 타 구단 동명이인 사진을 쓰지 않음
  // (2026.12.15 본인 사진 등록 뒤: 타 구단 동명이인(KIA 김도훈·LG 김동진) 사진이 아닌 본인 구단 폴더 사진이어야 함)
  for (const [id, folder] of [
    ['reserve2027-SSG-김도훈', '/SSG/김도훈.'],
    ['reserve2027-두산-김동진', '/OB/김동진.'],
  ] as const) {
    const photo = resolveLicensedRealPlayerPhoto(fresh.players[id]);
    assert.ok(photo && decodeURIComponent(photo.url).includes(folder), id);
  }
  assert.ok(decodeURIComponent(resolveLicensedRealPlayerPhoto(fresh.players['reserve2027-롯데-박건욱'])!.url).includes('/LT/박건욱.png'));

  const v54Save = structuredClone(fresh);
  for (const p of addedFresh) delete v54Save.players[p.id];
  v54Save.databaseVersion = 'v54_2027_kim_minsung_retired_coach';
  const beforeTiers = new Map(Object.values(v54Save.players).map((p) => [p.id, p.rosterTier]));
  sanitizeCareerOvrPotInPlace(v54Save);
  assert.equal(v54Save.databaseVersion, 'v62_2027_fa_service_time');
  assert.equal(Object.values(v54Save.players).filter((p) => p.id.startsWith('reserve2027-')).length, addedFresh.length);
  for (const [id, tier] of beforeTiers) {
    assert.equal(v54Save.players[id]?.rosterTier, tier, `existing player ${id} must keep its roster tier`);
  }
  const again = Object.keys(v54Save.players).length;
  sanitizeCareerOvrPotInPlace(v54Save);
  assert.equal(Object.keys(v54Save.players).length, again, 'migration must be idempotent');
}

/** 29. 울산 웨일즈 시즌 운영: 성적 보관 · 성장/노쇠 · 충원 · 출전 배분 · 방출 선수 합류와 KBO 복귀 */
function testUlsanWhalesSeasonOperation() {
  const c = createNewCareer({ teamId: 'LG', gmName: '울산운영', seed: 2901 });
  const uw = c.ulsanWhales!;

  // 출전 배분: 시리즈 승패와 투수 승패 일치, 주전이 백업보다 많이 출전
  const rng = new SeededRng(77);
  for (let i = 0; i < 38; i++) recordUlsanSeriesStatsInPlace(uw.roster, rng, i % 2 ? 2 : 1, i % 2 ? 1 : 2);
  const sum = (k: 'W' | 'L' | 'AB' | 'outs') => uw.roster.reduce((s, p) => s + (p.futuresStats?.[k] ?? 0), 0);
  assert.equal(sum('W'), 57);
  assert.equal(sum('L'), 57);
  assert.ok(sum('AB') / 114 > 28 && sum('AB') / 114 < 44, `경기당 타수 ${sum('AB') / 114}`);
  assert.ok(sum('outs') / 114 > 21 && sum('outs') / 114 < 31, `경기당 아웃 ${sum('outs') / 114}`);
  Object.assign(c.futuresStandings!['울산'], { games: 114, wins: 57, losses: 57, draws: 0 });

  // 10시즌 연속 전환: 인원·외국인·포지션·연령·능력치가 유지되고 이름 중복 없음
  for (let season = 2028; season <= 2037; season++) {
    const gone = uw.roster.find((p) => !p.transferredToTeamId && p.hasKboDraftHistory);
    if (gone) gone.transferredToTeamId = 'KT';
    resetUlsanWhalesForNewSeason(c, season);
    const r = uw.roster;
    assert.ok(r.length >= 46 && r.length <= 50, `${season} 인원 ${r.length}`);
    assert.equal(r.filter((p) => p.transferredToTeamId).length, 0);
    const foreigners = r.filter((p) => p.isForeign);
    assert.ok(foreigners.length >= 5 && foreigners.length <= uw.maxForeignPlayers);
    assert.ok(foreigners.every((p) => (p.totalCapUsd ?? 0) <= uw.foreignCapUsd));
    assert.ok(r.every((p) => p.isForeign || p.salaryKrwBillion >= uw.domesticMinSalaryBillion));
    assert.ok(r.filter((p) => p.role === '투수').length >= 18);
    assert.ok(r.filter((p) => p.position === 'C').length >= 3);
    assert.equal(new Set(r.map((p) => p.name)).size, r.length);
    assert.equal(new Set(r.map((p) => p.id)).size, r.length);
    const avg = (f: (p: (typeof r)[number]) => number) => r.reduce((s, p) => s + f(p), 0) / r.length;
    assert.ok(avg((p) => p.age) >= 22 && avg((p) => p.age) <= 28, `${season} 평균 나이 ${avg((p) => p.age)}`);
    assert.ok(avg((p) => p.ability) >= 51 && avg((p) => p.ability) <= 62, `${season} OVR ${avg((p) => p.ability)}`);
    assert.ok(r.every((p) => p.potential >= p.ability && p.age < 40));
  }
  assert.equal(uw.seasonHistory?.[0].season, 2036);
  assert.equal(uw.seasonHistory?.at(-1)?.wins, 57);
  const frozen = JSON.stringify(uw.roster);
  resetUlsanWhalesForNewSeason(c, 2037);
  assert.equal(JSON.stringify(uw.roster), frozen, '같은 시즌을 다시 처리해도 명단이 바뀌지 않아야 함');

  // KBO 방출 선수 합류 → 우리 구단이 재영입하면 원본 선수 기록 그대로 복귀
  const j = createNewCareer({ teamId: 'LG', gmName: '방출합류', seed: 2902 });
  j.phase = 'OFFSEASON';
  j.finances.cashBalanceBillion = 50;
  const released = Object.values(j.players).find(
    (p) =>
      p.teamId === 'KT' && p.category === '국내' && p.rosterTier === '2군' && !p.isTwoWay &&
      p.age <= 30 && p.ability >= 55 && p.ability <= 68 && p.militaryStatus !== '복무 중'
  )!;
  const serviceYears = released.serviceYears;
  released.rosterTier = 'FA';
  recordReleasedPlayerInPlace(j, released, 'KT');
  assert.equal(tryJoinReleasedPlayerToUlsanInPlace(j, released, 'KT'), true);
  assert.equal(released.rosterTier, '제외후보');
  const joined = j.ulsanWhales!.roster.find((p) => p.sourcePlayerId === released.id)!;
  assert.equal(joined.name, released.name);
  const back = transferPlayerFromUlsanWhales(j, joined.id);
  assert.equal(back.player.id, released.id, '새 선수로 복제되지 않아야 함');
  assert.equal(back.player.teamId, 'LG');
  assert.equal(back.player.rosterTier, '2군');
  assert.equal(back.player.serviceYears, serviceYears);
  assert.deepEqual(back.player.careerStats, released.careerStats);
  assert.equal(Object.values(back.nextCareer.players).filter((p) => p.name === released.name && p.birthDate === released.birthDate).length, 1);
  assert.equal(back.nextCareer.releasedPlayersTracker![0].status, '타구단 이적');
}

function testUlsanWhales2027RealRoster() {
  // 새 게임: 2027 현실 명단 (외국인 5명 재계약 · 신인 10명 · 은퇴/탈락/가상 선수 제외)
  const c = createNewCareer({ teamId: 'LG', gmName: '울산검증', seed: 56056 });
  const uw = c.ulsanWhales!;
  const names = new Set(uw.roster.map((p) => p.name));
  for (const n of ['오카준 아키타캐', '고바야신 주준', '알렉즈 훌', '나준 타이세우', '소남 유트']) {
    assert.ok(names.has(n), `foreign ${n} re-signed for 2027`);
  }
  assert.equal(uw.roster.filter((p) => p.isForeign).length, 5);
  assert.equal(uw.roster.filter((p) => p.isForeign).reduce((s, p) => s + (p.totalCapUsd ?? 0), 0), 395_000);
  for (const n of ['서정문', '신은균', '김현욱', '김범선', '이재빈', '정예근', '정민진', '김세진', '배한진', '최재용']) {
    assert.ok(names.has(n), `2027 rookie ${n}`);
  }
  for (const n of ['변상건', '고효진', '남궁찬', '석도혁', '마르코스 산체스', '강태윤', '유성민', '나준 유트', '쇼누 유트']) {
    assert.equal(names.has(n), false, `${n} must not be on the 2027 Ulsan roster`);
  }
  const nums = uw.roster.map((p) => p.uniformNumber);
  assert.equal(new Set(nums).size, nums.length, 'Ulsan uniform numbers must be unique');
  assert.ok(uw.roster.every((p) => p.isForeign || p.salaryKrwBillion >= 0.3));

  // 기존 세이브(v55): KBO 이적 완료 기록·퓨처스 기록 보존, 빠진 선수 정리
  const legacy = structuredClone(c);
  const legacyUw = buildInitialUlsanWhalesState();
  legacyUw.roster = legacyUw.roster.filter((p) => p.id !== 'ulsan-shono-yuto');
  legacyUw.roster.push({ ...legacyUw.roster[0], id: 'ulsan-ko-hyojun', name: '고효진', isForeign: false, uniformNumber: 65 });
  const dogyu = legacyUw.roster.find((p) => p.id === 'ulsan-kim-dogyu')!;
  dogyu.transferredToTeamId = '한화';
  dogyu.transferredSeason = 2027;
  legacyUw.transferHistory = [{ id: 'tx-1', season: 2027, date: '2027-06-01', playerId: dogyu.id, playerName: dogyu.name, toTeamId: '한화', transferFeeBillion: 0.3 } as never];
  legacyUw.seasonTransfersUsed = 1;
  const hall = legacyUw.roster.find((p) => p.id === 'ulsan-alex-hall')!;
  hall.futuresStats = { G: 12 } as never;
  legacy.ulsanWhales = legacyUw;
  legacy.databaseVersion = 'v55_2027_reserve_list_missing_players';
  sanitizeCareerOvrPotInPlace(legacy);
  assert.equal(legacy.databaseVersion, 'v62_2027_fa_service_time');
  const lu = legacy.ulsanWhales!;
  assert.equal(lu.roster.some((p) => p.name === '고효진'), false);
  assert.ok(lu.roster.some((p) => p.name === '소남 유트'));
  assert.equal(lu.roster.filter((p) => p.id === 'ulsan-kim-dogyu').length, 1, '이적 선수는 중복 없이 1명');
  assert.equal(lu.roster.find((p) => p.id === 'ulsan-kim-dogyu')!.transferredToTeamId, '한화', '이적 기록 보존');
  assert.equal(lu.transferHistory.length, 1);
  assert.equal(lu.seasonTransfersUsed, 1);
  assert.equal((lu.roster.find((p) => p.id === 'ulsan-alex-hall')!.futuresStats as { G?: number } | undefined)?.G, 12);

  // 이미 반영된 명단에 다시 적용해도 그대로 (멱등)
  const before = JSON.stringify(lu.roster.map((p) => p.id));
  applyReal2027UlsanRosterInPlace(lu);
  assert.equal(JSON.stringify(lu.roster.map((p) => p.id)), before);
}

function testGoldenGloveUsesActualPosition() {
  const c = createNewCareer({ teamId: 'LG', gmName: '골글', seed: 4242 });
  const hitters = Object.values(c.players).filter((p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군');
  const p = hitters.find((x) => x.position === 'RF')!;
  const line = (position: string, extra: object = {}) =>
    ({ playerId: p.id, name: p.name, position, PA: 4, AB: 4, H: 2, B2: 0, B3: 0, HR: 1, BB: 0, HBP: 0, SF: 0, SO: 0, R: 1, RBI: 2, SB: 0, TB: 5, ...extra });
  const setSeason = (dh: number, rf: number) => {
    const g = dh + rf;
    c.gamesLedger = Array.from({ length: g }, (_, i) => ({
      id: `g${i}`, round: i + 1, isPostseason: false,
      boxscore: { awayBatters: [line(i < dh ? 'DH' : 'RF')], homeBatters: [], awayPitchers: [], homePitchers: [] },
    })) as never;
    p.stats = { G: g, PA: g * 4, AB: g * 4, H: g * 2, B2: 0, B3: 0, HR: g, BB: 0, HBP: 0, SF: 0, SO: 0, R: g, RBI: g * 2, SB: 0, TB: g * 5 };
  };
  const winnersOf = () => {
    const x = structuredClone(c);
    x.phase = 'OFFSEASON';
    return runOfficialSeasonAwardsCeremonyInPlace(x).awards.goldenGloves.filter((g) => g.playerId === p.id).map((g) => g.positionLabel);
  };
  for (const twoWay of [false, true]) {
    p.isTwoWay = twoWay || undefined;
    setSeason(130, 5);
    assert.deepEqual(winnersOf(), ['지명타자'], '등록 포지션이 우익수여도 지명타자로 뛰면 지명타자 부문');
    setSeason(5, 130);
    assert.deepEqual(winnersOf(), ['외야수']);
    const usage = getReliablePositionUsage(p, buildSeasonPositionUsage(c))!;
    assert.equal(usage.innings.OF, 130 * 9);
    assert.equal(usage.dhPA, 20);
  }
  setSeason(130, 5);
  const live = computeLiveAwardRaces(c).goldenGloveByPos;
  assert.ok(live.find((g) => g.positionLabel === '지명타자')!.candidates.some((x) => x.playerId === p.id));
  assert.equal(live.find((g) => g.positionLabel.startsWith('외야수'))!.candidates.some((x) => x.playerId === p.id), false);
  // 경기 기록이 없는 예전 세이브는 등록 포지션으로 판정
  c.gamesLedger = [];
  assert.equal(getReliablePositionUsage(p, buildSeasonPositionUsage(c)), undefined);
}

function testLineupRestAndDevelopmentalRatings() {
  const c = createNewCareer({ teamId: 'LG', gmName: '체력', seed: 4243 });
  const p = Object.values(c.players).find((x) => x.teamId === 'LG' && x.role === '타자' && x.position === 'SS')!;
  const at = (age: number, streak: number, fatigue = 10) => {
    p.age = age;
    p.ability = 75;
    p.fatigue = fatigue;
    p.overuse = { consecutiveStarts: streak, consecutivePitchDays: 0, highPitchCountGames: 0, recent7dPitches: 0, riskLevel: '정상' };
    return p;
  };
  assert.equal(getPlannedRestProbability(at(26, 10), 'SS'), 0, '젊은 주전은 10경기 연속 선발로 쉬지 않음');
  assert.ok(getPlannedRestProbability(at(37, 10), 'SS') > 0.4, '고참은 10경기 연속 선발이면 휴식 대상');
  assert.ok(
    getPlannedRestProbability(at(37, 8), 'SS', '주전 우선') < getPlannedRestProbability(at(37, 8), 'SS', '휴식 우선')
  );
  assert.ok(getPlannedRestProbability(at(26, 14, 65), 'SS') > 0, '피로가 쌓이면 더 일찍 휴식');
  assert.equal(isGarbageTime(8, -6), true);
  assert.equal(isGarbageTime(7, 6), false);

  // 육성선수 시장: 미지명 선수 수준, POT 76 이상 없음
  let total = 0;
  let gems = 0;
  for (let s = 1; s <= 40; s++) {
    c.seed = s * 77;
    c.developmentalMarket = [];
    ensureSeasonDevelopmentalMarket(c, true);
    for (const x of c.developmentalMarket!) {
      total += 1;
      if (x.potential > 68) gems += 1;
      assert.ok(x.ability >= 42 && x.ability <= 50 && x.potential >= 58 && x.potential <= 75);
    }
  }
  assert.ok(gems / total < 0.12, `고잠재 육성 후보 비율 ${gems}/${total}`);
  // 진행 중 세이브: 미영입 후보만 1회 하향, 다시 불러도 그대로
  const base = { ...c.developmentalMarket![0], ratingRevision: undefined, ability: 57, potential: 81 };
  c.developmentalMarket = [base, { ...base, id: 'dev-cand-x-2', signed: true }];
  ensureSeasonDevelopmentalMarket(c);
  ensureSeasonDevelopmentalMarket(c);
  assert.deepEqual(c.developmentalMarket.map((x) => [x.ability, x.potential]), [[50, 68], [57, 81]]);
}

function testOverseasClubMovesAreRare() {
  // MLB 진출 선수: 부진해도 한 시즌에 여러 번 팀을 옮기지 않음
  const clubOf = (s?: string) => (s ?? '').split(' (')[0];
  let playerSeasons = 0;
  let moves = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const c = createNewCareer({ teamId: 'LG', gmName: '해외', seed });
    const rng = new SeededRng(seed * 77);
    for (let y = 2027; y < 2031; y++) {
      c.season = y;
      const active = c.amateurAndOverseas!.overseasPlayers.filter((o) => o.status === '현역');
      for (let m = 4; m <= 9; m++) {
        for (const d of ['01', '15']) processBiweeklyOverseasProgressionInPlace(c, rng, `${y}-0${m}-${d}`);
      }
      for (const o of active) {
        const inSeason = o.transferHistory.filter(
          (h) => h.eventType === '트레이드' && h.date >= `${y}-04` && clubOf(h.fromClub) !== clubOf(h.toClub)
        ).length;
        assert.ok(inSeason <= 1, `${o.name} ${y}시즌 중 ${inSeason}회 이적`);
        playerSeasons++;
        moves += inSeason;
      }
      c.season = y + 1;
      advanceAmateurAndOverseasSeasonInPlace(c, rng);
    }
  }
  assert.ok(playerSeasons > 50);
  assert.ok(moves / playerSeasons < 0.25, `시즌 중 이적 빈도 ${(moves / playerSeasons).toFixed(2)}`);
}

function testAiClubTradesAndCapGrowth() {
  // 샐러리캡: 2028년까지 공식 발표액, 2029년부터 매년 8% 상향
  assert.equal(getAnnualKboCapManwon(2028), 1_587_294);
  assert.equal(getAnnualKboCapManwon(2029), 1_714_278);
  for (let y = 2029; y < 2045; y++) assert.ok(getAnnualKboCapManwon(y + 1) > getAnnualKboCapManwon(y) * 1.079);

  // AI 구단 간 트레이드: 사용자 구단 제외, 1군·정식선수 인원 유지, 같은 선수 재이적 없음
  const c = createNewCareer({ teamId: 'LG', gmName: '트레이드', seed: 5 });
  c.phase = 'REGULAR_SEASON';
  c.gamesPlayed = 40;
  const count = (tier: string) => {
    const m: Record<string, number> = {};
    for (const p of Object.values(c.players)) if (p.rosterTier === tier) m[p.teamId] = (m[p.teamId] ?? 0) + 1;
    return m;
  };
  const before1 = count('1군');
  const before2 = count('2군');
  const beforeTeam = new Map(Object.values(c.players).map((p) => [p.id, p.teamId]));
  let deals = 0;
  for (let i = 0; i < 8; i++) {
    deals += runAiClubTradesInPlace(c, new SeededRng(100 + i), {
      date: `2027-05-${String(10 + i)}`,
      maxDeals: 1,
      tag: '[리그 트레이드]',
      allowPicks: true,
    });
  }
  assert.ok(deals >= 3, `성사 ${deals}건`);
  assert.deepEqual(count('1군'), before1);
  assert.deepEqual(count('2군'), before2);
  const moved = Object.values(c.players).filter((p) => beforeTeam.get(p.id) !== p.teamId);
  assert.equal(moved.length, deals * 2);
  for (const p of moved) {
    assert.ok(p.teamId !== 'LG' && beforeTeam.get(p.id) !== 'LG');
    assert.equal(p.category, '국내');
    const old = c.teams[beforeTeam.get(p.id)!];
    for (const o of [old.lineupOrder, old.benchOrder, old.rotationOrder, old.bullpenOrder]) assert.ok(!o.includes(p.id));
  }
  for (const t of Object.keys(c.teams) as (keyof typeof c.teams)[]) assert.equal(c.teams[t].lineupOrder.length, 9);
  const perClub: Record<string, number> = {};
  for (const p of moved) perClub[p.teamId] = (perClub[p.teamId] ?? 0) + 1;
  assert.ok(Object.values(perClub).every((n) => n <= 2));
}

async function testSaveSlicesAndStandingsCache() {
  let c = createNewCareer({ teamId: 'LG', gmName: '속도', seed: 4244 });
  c.phase = 'REGULAR_SEASON';
  const before = c;
  for (let i = 0; i < 3; i++) c = simulateNextRegularGame(c).nextCareer;
  // 나눠 만든 세이브 문자열은 JSON.stringify와 완전히 같음 (경기 기록 캐시 재사용 후에도 동일)
  for (let i = 0; i < 2; i++) assert.equal((await serializeCareerInSlices(c)).join(''), JSON.stringify(c));
  // 경기 진행이 이전 상태의 경기 목록을 바꾸지 않음
  assert.equal(before.gamesLedger.length, 0);
  const cloned = cloneCareerState(c);
  cloned.gamesLedger.pop();
  cloned.players[Object.keys(cloned.players)[0]].fatigue = 99;
  assert.equal(c.gamesLedger.length, 15);
  assert.notEqual(c.players[Object.keys(c.players)[0]].fatigue, 99);
  // 순위표 캐시: 받은 행을 고쳐도 다음 결과에 영향 없고, 경기가 바뀌면 다시 계산
  const rows = computeStandings(c.gamesLedger);
  const saved = structuredClone(rows);
  rows[0].wins = 999;
  assert.deepEqual(computeStandings(c.gamesLedger), saved);
  const g = structuredClone(c.gamesLedger.find((x) => !x.isDraw)!);
  c.gamesLedger[c.gamesLedger.findIndex((x) => x.id === g.id)] = { ...g, winner: g.loser, loser: g.winner, awayRuns: g.homeRuns, homeRuns: g.awayRuns };
  assert.notDeepEqual(computeStandings(c.gamesLedger), saved);
  assert.deepEqual(computeStandings(c.gamesLedger), computeStandings([...c.gamesLedger]));
}

function testUlsanWhalesRealProfiles() {
  const c = createNewCareer({ teamId: 'LG', gmName: '울산프로필', seed: 1303 });
  const uw = c.ulsanWhales!;
  const get = (name: string) => uw.roster.find((p) => p.name === name)!;
  assert.ok(uw.roster.every((p) => p.birthDate && p.handedness && p.heightCm && p.weightKg), '전원 실제 프로필 보유');
  assert.equal(get('진현욱').birthDate, '1998-12-22');
  assert.equal(get('진현욱').age, 28);
  assert.equal(get('노강문').birthDate, '2007-06-04');
  assert.equal(get('노강문').age, 19);
  assert.equal(get('고바야신 주준').birthDate, '2001-05-07');
  // 하재현: SSG가 아니라 울산 소속, 중복 없음
  assert.ok(get('하재현'));
  assert.equal(c.players['v15-0193'].rosterTier, '제외후보');
  const noh = c.draftState.candidates.find((x) => x.name === '노강문')!;
  assert.equal(noh.birthDate, '2007-06-04');
  assert.equal(noh.throws, 'R');
  assert.equal(c.draftState.candidates.some((x) => x.name === '박제빈'), false, 'SSG 지명 경력 선수는 드래프트 대상 아님');

  // 개정 전 세이브 정정: 생년월일·명단·드래프트 후보·이적 선수, 기록 보존, 멱등
  const old = structuredClone(c);
  const ouw = old.ulsanWhales!;
  delete ouw.realRosterRevision;
  ouw.roster = ouw.roster.filter((p) => p.name !== '하재현' && p.name !== '심재문');
  const jin = ouw.roster.find((p) => p.id === 'ulsan-jin-hyunwoo')!;
  Object.assign(jin, { birthDate: null, birthYear: 2004, age: 23, isOverseasUnentered: true, futuresStats: { G: 7 } });
  ouw.roster.push({ ...jin, id: 'ulsan-min-sungwoo', name: '남궁찬', uniformNumber: 38 });
  ouw.transferHistory = [{ id: 't', season: 2027, date: '2027-06-01', playerId: 'ulsan-shono-yuto', playerName: '쇼누 유트' } as never];
  const ha = old.players['v15-0193'];
  ha.rosterTier = '2군';
  ha.releaseNote = undefined;
  const oldNoh = old.draftState.candidates.find((x) => x.name === '노강문')!;
  Object.assign(oldNoh, { birthDate: '2005-06-15', birthYear: 2005, age: 21 });
  old.draftState.candidates.push({ ...oldNoh, id: 9001, name: '석도혁' });
  const moved = structuredClone(Object.values(old.players).find((p) => p.teamId === '한화' && p.rosterTier === '2군')!);
  Object.assign(moved, { id: 'kbo-from-ulsan-ulsan-ye-jinwon-2027', name: '예진완', birthDate: '1999-06-15' });
  old.players[moved.id] = moved;
  sanitizeCareerOvrPotInPlace(old);
  const nuw = old.ulsanWhales!;
  const njin = nuw.roster.find((p) => p.name === '진현욱')!;
  assert.equal(njin.birthDate, '1998-12-22');
  assert.equal(njin.age, 28);
  assert.equal(njin.isOverseasUnentered, undefined);
  assert.equal((njin.futuresStats as { G?: number }).G, 7, '퓨처스 기록 보존');
  assert.equal(nuw.roster.some((p) => p.name === '남궁찬'), false);
  assert.ok(nuw.roster.some((p) => p.name === '심재문') && nuw.roster.some((p) => p.name === '하재현'));
  assert.equal(old.players['v15-0193'].rosterTier, '제외후보');
  assert.equal(nuw.transferHistory[0].playerName, '소남 유트');
  assert.equal(old.draftState.candidates.find((x) => x.name === '노강문')!.birthDate, '2007-06-04');
  assert.equal(old.draftState.candidates.some((x) => x.name === '석도혁'), false);
  assert.equal(old.players[moved.id].birthDate, '1999-03-16');
  assert.equal(nuw.roster.some((p) => p.name === '예진완'), false, 'KBO 이적 선수 중복 없음');
  const once = JSON.stringify(nuw);
  sanitizeCareerOvrPotInPlace(old);
  assert.equal(JSON.stringify(old.ulsanWhales), once);

  // 시즌 중 세이브: 하재현이 SSG에 남아 있으면 울산에 중복 등록하지 않음
  const mid = structuredClone(c);
  delete mid.ulsanWhales!.realRosterRevision;
  mid.gamesPlayed = 30;
  mid.players['v15-0193'].rosterTier = '2군';
  sanitizeCareerOvrPotInPlace(mid);
  assert.equal(mid.players['v15-0193'].rosterTier, '2군');
  assert.equal(mid.ulsanWhales!.roster.some((p) => p.name === '하재현'), false);
}

function testRookieDraftProEntryOvr() {
  // 환산 곡선: 하위권 유지, 상위권 압축, 단조 증가
  assert.equal(convertAmateurAbilityToProEntry(40, '고졸'), 40);
  assert.equal(convertAmateurAbilityToProEntry(57, '고졸'), 51);
  assert.equal(convertAmateurAbilityToProEntry(59, '대학'), 54);
  for (let a = 38; a < 70; a++) {
    assert.ok(convertAmateurAbilityToProEntry(a + 1, '고졸') >= convertAmateurAbilityToProEntry(a, '고졸'));
  }

  // 새 게임 드래프트 풀: 아마추어 출신 후보의 OVR 상한·평균 하향, POT은 아마추어 DB 원본 그대로
  const c = createNewCareer({ teamId: 'LG', gmName: '신인OVR', seed: 5757 });
  const prospects = new Map((c.amateurAndOverseas?.prospects ?? []).map((p) => [p.permanentId, p]));
  const amateurCands = c.draftState.candidates.filter(
    (x) => !x.isOverseasReturnee && !x.isTwoWay && x.originType !== '독립리그' && x.permanentId && prospects.has(x.permanentId)
  );
  assert.ok(amateurCands.length >= 20);
  // 가상 생성 후보 포함 전체 신인 풀(해외파 복귀·울산·이도류 제외) 입단 OVR 상한
  const entryPool = c.draftState.candidates.filter(
    (x) => !x.isOverseasReturnee && !x.isTwoWay && x.originType !== '독립리그'
  );
  assert.ok(entryPool.length >= 140);
  assert.ok(
    entryPool.every((x) => x.ability <= (x.originType === '대학' ? 60 : 54)),
    'rookie entry OVR must stay at or below 54 (HS) / 60 (college)'
  );
  // 대졸은 같은 잠재력대의 고졸보다 현재 능력치가 확실히 높아야 함 (즉시전력 지명 가치)
  const mean = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);
  const inBand = (o: string) =>
    entryPool.filter((x) => x.originType === o && x.potential >= 64 && x.potential <= 75).map((x) => x.ability);
  assert.ok(mean(inBand('대학')) - mean(inBand('고졸')) >= 5, 'college entrants must be clearly more pro-ready');
  // 기존 세이브의 지명 전 풀은 1회만 보정, 지명이 시작된 풀은 그대로
  const preCollege = structuredClone(c);
  delete preCollege.draftState.collegeReadinessCalibrated;
  const col = preCollege.draftState.candidates.find((x) => x.originType === '대학' && !x.isTwoWay && !x.isOverseasReturnee)!;
  col.ability = 48;
  col.potential = 74;
  const startedPool = structuredClone(preCollege);
  startedPool.draftState.picks = [{} as (typeof startedPool.draftState.picks)[number]];
  sanitizeCareerOvrPotInPlace(preCollege);
  sanitizeCareerOvrPotInPlace(preCollege);
  const colAfter = preCollege.draftState.candidates.find((x) => x.id === col.id)!;
  assert.equal(colAfter.ability, 53, 'college readiness must be applied exactly once');
  assert.equal(colAfter.potential, 74);
  sanitizeCareerOvrPotInPlace(startedPool);
  assert.equal(startedPool.draftState.candidates.find((x) => x.id === col.id)!.ability, 48);
  assert.ok(entryPool.every((x) => x.potential >= x.ability + 6));
  for (const x of amateurCands) {
    const src = prospects.get(x.permanentId!)!;
    assert.equal(x.potential, src.potential, 'POT must be preserved');
    // 아마추어 DB는 드래프트 풀 편입 이후에도 성장할 수 있으므로 환산값 이하인지 확인
    assert.ok(
      x.ability <=
        applyCollegeReadinessToEntryOvr(convertAmateurAbilityToProEntry(src.ability, x.originType), x.originType, src.potential)
    );
    assert.ok(x.ability <= (x.originType === '대학' ? 60 : 54), `amateur entry OVR too high: ${x.name} ${x.ability}`);
  }

  // 기존 세이브(v56) 미개최 드래프트 풀 1회 환산 (POT·지명 완료 선수 불변, 재실행해도 추가 하락 없음)
  assert.equal(c.draftState.proEntryOvrCalibrated, true, 'new pools are marked as already converted');
  assert.equal(c.draftState.twoWayProEntryCalibrated, true);

  // 이도류(투타겸업) 신인: 입단 OVR 52~56 (기존 56~63) · POT 91+ 유지
  let twoWaySeen = 0;
  for (let seed = 1; seed <= 400 && twoWaySeen < 3; seed++) {
    const pool = generate150DraftCandidates(seed * 7919, false, 2028);
    const tw = pool.find((x) => x.isTwoWay);
    if (!tw) continue;
    twoWaySeen += 1;
    assert.ok(tw.ability >= 52 && tw.ability <= 56, `two-way rookie entry OVR ${tw.ability}`);
    assert.ok(tw.potential >= 91);
    assert.ok(Math.max(...pool.filter((x) => !x.isTwoWay && x.originType !== '대학').map((x) => x.ability)) <= tw.ability + 4);
  }
  assert.ok(twoWaySeen >= 1, 'two-way rookie must appear within 400 seeds');
  // 기존 세이브 풀의 이도류 후보(환산 전 60) → v58에서 1회 환산
  const twLegacy = structuredClone(c);
  delete twLegacy.draftState.twoWayProEntryCalibrated;
  const twCand = twLegacy.draftState.candidates.find((x) => x.originType === '고졸' && !x.isOverseasReturnee)!;
  twCand.isTwoWay = true;
  twCand.ability = 60;
  twLegacy.databaseVersion = 'v57_rookie_draft_pro_entry_ovr';
  sanitizeCareerOvrPotInPlace(twLegacy);
  assert.equal(twLegacy.databaseVersion, 'v62_2027_fa_service_time');
  assert.equal(twLegacy.draftState.candidates.find((x) => x.id === twCand.id)!.ability, 53);
  // 이미 환산된 풀은 v57 마이그레이션이 다시 낮추지 않음 (새 게임 생성 직후 이중 환산 방지)
  const fresh = structuredClone(c);
  const freshSample = fresh.draftState.candidates.find((x) => !x.isOverseasReturnee && !x.isTwoWay && x.originType === '고졸')!;
  const freshBefore = freshSample.ability;
  fresh.databaseVersion = 'v56_2027_ulsan_whales_real_roster';
  sanitizeCareerOvrPotInPlace(fresh);
  assert.equal(fresh.draftState.candidates.find((x) => x.id === freshSample.id)!.ability, freshBefore, 'no double conversion');

  const legacy = structuredClone(c);
  delete legacy.draftState.proEntryOvrCalibrated; // 패치 이전 세이브의 풀
  const sample = legacy.draftState.candidates.find((x) => !x.isOverseasReturnee && !x.isTwoWay && x.originType === '고졸')!;
  sample.ability = 57;
  sample.scoutedAbility = 58;
  const potBefore = sample.potential;
  legacy.databaseVersion = 'v56_2027_ulsan_whales_real_roster';
  sanitizeCareerOvrPotInPlace(legacy);
  const after = legacy.draftState.candidates.find((x) => x.id === sample.id)!;
  assert.equal(legacy.databaseVersion, 'v62_2027_fa_service_time');
  assert.equal(after.ability, 51);
  assert.equal(after.scoutedAbility, 52);
  assert.equal(after.potential, potBefore);
  sanitizeCareerOvrPotInPlace(legacy);
  assert.equal(legacy.draftState.candidates.find((x) => x.id === sample.id)!.ability, 51, 'migration must run once');

  // 데뷔 전 신인: 드래프트 직후 시즌 전환(비시즌)만으로 OVR이 오르지 않음 (스프링캠프 +1 이내만 허용)
  let d = createNewCareer({ teamId: 'LG', gmName: '데뷔전성장', seed: 5858 });
  d.phase = 'INTRO';
  d = autoCompleteRemainingDraft(d).nextCareer;
  const draftClass = d.draftState.season;
  const rookies = Object.values(d.players).filter((p) => p.draftYear === draftClass && p.id.includes('-신인-'));
  assert.ok(rookies.length >= 100);
  const beforeOvr = new Map(rookies.map((p) => [p.id, p.ability]));
  d.phase = 'OFFSEASON';
  d = advanceToNextSeason(d).nextCareer;
  for (const [id, ovr] of beforeOvr) {
    const p = d.players[id];
    if (!p) continue;
    assert.ok(p.ability - ovr <= 1, `pre-debut rookie ${p.name} grew ${ovr}->${p.ability} before playing`);
  }
}

function testDraftNightCinematicData() {
  // 아마추어 기록 파서: 존재하는 기록만 추출 (없는 기록은 생략)
  const pit = parseDraftAmateurStats('[가상 신인] 18G ERA 2.10, 54IP, 최고 151km/h', '투수');
  assert.deepEqual(pit.map((s) => `${s.key}:${s.display}`), ['G:18', 'ERA:2.10', 'IP:54', 'VELO:151km/h']);
  const bat = parseDraftAmateurStats('36G AVG .312, 43H, 3HR, 26RBI, 17SB, OBP .398 SLG .421 OPS .819 (가상 기록)', '타자');
  assert.deepEqual(bat.map((s) => `${s.key}:${s.display}`), ['G:36', 'AVG:.312', 'HR:3', 'RBI:26', 'SB:17', 'OPS:.819']);
  const ulsanP = parseDraftAmateurStats('울산 웨일즈 퓨처스 12G 3승2패 ERA 3.10 · 우완', '투수');
  assert.deepEqual(ulsanP.map((s) => s.key), ['G', 'WL', 'ERA']);
  assert.equal(parseDraftAmateurStats('고교 상위권 포수 유망주 (세부 수치 미확인)', '타자').length, 0);
  const structured = parseDraftAmateurStats('', '투수', { seasonG: 14, fastballKmh: 149.6, pitchingLine: { w: 7, l: 2, era: 1.85, ip: 63.1, so: 71 } });
  assert.deepEqual(structured.map((s) => `${s.key}:${s.display}`), ['G:14', 'WL:7승 2패', 'ERA:1.85', 'IP:63.1', 'SO:71', 'VELO:150km/h']);

  // 실제 지명 확정 후 데이터: 1라운드만 대상 · 전체 1순위는 실제 전체 순번으로 판단
  let c = createNewCareer({ teamId: 'LG', gmName: '드래프트연출', seed: 1818 });
  c.phase = 'INTRO';
  c = autoCompleteRemainingDraft(c).nextCareer;
  const items = collectNewDraftCinematicPicks(c, 0, { fogOfWarScouting: true });
  const r1Count = c.draftState.picks.filter((p) => p.round === 1).length;
  assert.equal(items.length, r1Count, 'only round-1 picks get a cinematic');
  assert.equal(r1Count, c.draftState.draftOrder.length);
  assert.ok(items[0].isFirstOverall && items[0].overallPick === 1);
  assert.ok(items[0].backgroundUrl.includes('draft-first-pick.webp'));
  assert.ok(items.slice(1).every((d) => !d.isFirstOverall && d.backgroundUrl.includes('draft-round-one.webp')));
  assert.deepEqual(items.map((d) => d.overallPick), items.map((_, i) => i + 1), 'played in actual overall pick order');
  for (const d of items) {
    assert.ok(d.player.name && !d.player.name.endsWith('(신인)'));
    assert.ok(d.playerRecord, `drafted player record must exist for ${d.player.name}`);
    if (d.isMyTeam) assert.equal(d.ratings.fogged, false);
    if (d.ratings.fogged) assert.equal(d.ratings.ovr, undefined, 'fogged ratings must not expose exact OVR');
  }
  // 2라운드 이후 지명은 대상 아님
  const r2Index = c.draftState.picks.findIndex((p) => p.round === 2);
  assert.equal(buildDraftPickCinematicData(c, r2Index), null);
  assert.equal(collectNewDraftCinematicPicks(c, r1Count).length, 0);
  // 배경 이미지 3종 존재
  for (const f of ['draft-main-stage.webp', 'draft-first-pick.webp', 'draft-round-one.webp']) {
    assert.ok(fs.statSync(path.join(process.cwd(), 'public', 'assets', 'draft', f)).size > 50_000, f);
  }
}

function testInjuryDemotedPlayerAutoRecall() {
  // 부상 → 2군 말소 → 자동 진행 중 완치 → 재등록 제한(10경기) 경과 후 1군 자동 복귀
  let career = createNewCareer({ teamId: 'LG', gmName: '부상복귀테스트', seed: 4242 });
  career.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 2; i++) career = simulateNextRegularGame(career).nextCareer;
  const me = career.playerTeamId;
  const target = Object.values(career.players)
    .filter((p) => p.teamId === me && p.rosterTier === '1군' && p.role === '타자' && !p.injury && p.category === '국내')
    .sort((a, b) => b.ability - a.ability)[0];
  assert.ok(target);
  career.players[target.id].injury = {
    id: 'inj-test-recall',
    playerId: target.id,
    playerName: target.name,
    teamId: me,
    description: '테스트 햄스트링 손상',
    severity: '보통',
    daysTotal: 4,
    daysRemaining: 4,
    occurredRound: career.gamesPlayed,
    occurredDate: '2027-04-01',
  };
  career = demotePlayer(career, target.id);
  assert.equal(career.players[target.id].rosterTier, '2군');
  const demotedAt = career.players[target.id].lastDemotedRound!;
  let recalledAt = -1;
  for (let i = 0; i < 20 && recalledAt < 0; i++) {
    career = simulateNextRegularGame(career).nextCareer;
    const p = career.players[target.id];
    if (p.rosterTier === '1군') recalledAt = career.gamesPlayed;
    // 부상 회복은 확률적으로 며칠 늦어질 수 있어 재등록 제한(10경기) 전 완치 여부만 확인
    else if (career.gamesPlayed - demotedAt >= 8) assert.equal(p.injury, null, 'injury should heal');
  }
  assert.ok(recalledAt > 0, 'healed injury-demoted player must be auto recalled to 1군');
  assert.ok(recalledAt - demotedAt >= 10, `10-day re-registration rule kept (${recalledAt - demotedAt})`);
  const p = career.players[target.id];
  assert.equal(p.recallAfterInjuryPending, undefined);
  const first = Object.values(career.players).filter((x) => x.teamId === me && x.rosterTier === '1군');
  assert.ok(first.length <= 30, `1군 등록 30명 유지 (${first.length})`);
  assert.ok(first.filter((x) => x.gameDayActive).length <= 28, '출장 28명 유지');
  assert.ok(career.transactionLogs.some((l) => l.summary.includes('부상 완치 1군 자동 복귀')));
  // 복귀 알림 + 부상으로 빠진 경기는 출전 불만 사유가 아님
  const notice = (career.injuryReturnNotices ?? []).filter((n) => n.playerId === target.id);
  assert.equal(notice.length, 1, '같은 선수 알림은 최신 1건');
  assert.equal(notice[0].kind, 'RECALLED');
  assert.ok((career.players[target.id].injuryMissedGames?.games ?? 0) >= 4);
  const causes = diagnosePlayerDissatisfaction(career, career.players[target.id]).causes;
  assert.ok(!causes.includes('출전 기회 부족') && !causes.includes('2군 강등'), causes.join(','));

  // 의료진 조기 복귀 승인으로 완치된 부상 말소 선수도 자동 복귀 대기 표시 (정규시즌 한정)
  let cm = createNewCareer({ teamId: 'LG', gmName: '조기복귀테스트', seed: 4244 });
  cm.phase = 'REGULAR_SEASON';
  cm = simulateNextRegularGame(cm).nextCareer;
  const medT = Object.values(cm.players).find((x) => x.teamId === me && x.rosterTier === '1군' && x.role === '투수' && !x.injury && x.category === '국내')!;
  cm.players[medT.id].injury = {
    id: 'inj-test-med', playerId: medT.id, playerName: medT.name, teamId: me, description: '테스트 어깨 염증',
    severity: '보통', daysTotal: 10, daysRemaining: 3, occurredRound: cm.gamesPlayed, occurredDate: '2027-04-01',
  };
  const dissBefore = getPlayerDissatisfaction(cm.players[medT.id]);
  cm = demotePlayer(cm, medT.id);
  assert.equal(getPlayerDissatisfaction(cm.players[medT.id]), dissBefore, '부상 말소는 강등 불만을 만들지 않음');
  cm = decideMedicalReturn(cm, medT.id, 'early').nextCareer;
  assert.equal(cm.players[medT.id].injury, null);
  assert.equal(cm.players[medT.id].recallAfterInjuryPending, true, 'medical early return must flag auto recall');
  // 오프시즌 완치는 대기 표시하지 않음 (다음 시즌 이월 방지)
  const off = structuredClone(cm);
  off.phase = 'OFFSEASON';
  const offP = off.players[medT.id];
  offP.recallAfterInjuryPending = undefined;
  offP.injury = {
    id: 'inj-off', playerId: medT.id, playerName: medT.name, teamId: me, description: '테스트',
    severity: '경미', daysTotal: 3, daysRemaining: 1, occurredRound: 0, occurredDate: '2027-11-01',
  };
  offP.lastDemotedRound = 5;
  markInjuryDemotedPlayerForRecallInPlace(off, offP);
  assert.equal(offP.recallAfterInjuryPending, undefined);
  // 부상 없이 단장이 직접 내린 선수(부진 말소)는 자동 복귀 대상이 아님
  let c2 = createNewCareer({ teamId: 'LG', gmName: '부진말소테스트', seed: 4243 });
  c2.phase = 'REGULAR_SEASON';
  c2 = simulateNextRegularGame(c2).nextCareer;
  const slump = Object.values(c2.players).find((x) => x.teamId === me && x.rosterTier === '1군' && x.role === '타자' && !x.injury)!;
  c2 = demotePlayer(c2, slump.id);
  for (let i = 0; i < 14; i++) c2 = simulateNextRegularGame(c2).nextCareer;
  assert.equal(c2.players[slump.id].rosterTier, '2군', 'non-injury demotion stays as GM decided');

  // 트레이드 히스토리: 맞트레이드 상대·함께 이적 선수 · 실제 이력 표기
  let c3 = createNewCareer({ teamId: 'LG', gmName: '트레이드이력', seed: 777 });
  const give = Object.values(c3.players).filter((x) => x.teamId === 'LG' && x.category === '국내' && x.ability < 70 && !x.injury).slice(0, 2);
  const recv = Object.values(c3.players).filter((x) => x.teamId === 'KIA' && x.category === '국내' && x.ability < 62 && !x.injury).slice(0, 1);
  c3 = executeTradeProposal(c3, 'KIA', give.map((x) => x.id), recv.map((x) => x.id), 0, null, true).nextCareer;
  const h0 = buildPlayerTradeHistory(c3, c3.players[give[0].id]);
  assert.equal(h0.length, 1);
  assert.equal(h0[0].fromTeamId, 'LG');
  assert.equal(h0[0].toTeamId, 'KIA');
  assert.deepEqual(h0[0].receivedPlayers.map((x) => x.playerId), [recv[0].id]);
  assert.deepEqual(h0[0].movedTogether.map((x) => x.playerId), [give[1].id]);
  assert.equal(h0[0].isRealHistory, false);
  const hr = buildPlayerTradeHistory(c3, c3.players[recv[0].id]);
  assert.deepEqual(hr[0].receivedPlayers.map((x) => x.playerId).sort(), give.map((x) => x.id).sort());
  const realTraded = Object.values(c3.players).find((x) => (x.careerTeamHistory ?? []).some((h) => h.moveType === '트레이드' && (h.transferDate ?? '') < '2027'));
  if (realTraded) assert.ok(buildPlayerTradeHistory(c3, realTraded).every((t) => t.isRealHistory || (t.date ?? '') >= '2027'));
}

function testGmDismissalProtection() {
  const makeFailing = (teamId: TeamId, season = 2027): CareerSave => {
    const c = createNewCareer({ teamId: 'LG', gmName: '해고테스트', seed: 99 });
    ensureFranchiseState(c);
    c.playerTeamId = teamId;
    c.season = season;
    c.ownerEval = { ...buildInitialOwnerEval('LG', season), targetRank: -8, ownerTrust: 20 };
    c.teams[teamId] = {
      ...c.teams.LG, teamId, fanSentiment: 5, popularity: 5, clubReputation: 30, atmosphere: '나쁨',
    };
    c.finances.seasonRevenueBillion = 0;
    c.finances.seasonExpenseBillion = 400;
    return c;
  };
  const normal = makeFailing('LG');
  evaluateSeasonOwnerGrade(normal);
  assert.equal(normal.ownerEval!.isFired, true, '기존 구단은 종전처럼 해임될 수 있음');

  const safe = makeFailing('LG');
  safe.gmDismissalDisabled = true;
  evaluateSeasonOwnerGrade(safe);
  assert.equal(safe.ownerEval!.isFired, false);
  assert.equal(safe.ownerEval!.lastSeasonVerdict, '유임 (경고)');

  // 이미 해임 통보를 받은 세이브에서 켜면 취소
  assert.equal(revokeGmDismissalIfProtectedInPlace(normal), false);
  normal.gmDismissalDisabled = true;
  assert.equal(revokeGmDismissalIfProtectedInPlace(normal), true);
  assert.equal(normal.ownerEval!.isFired, false);
  assert.equal(normal.gmJobOffers!.length, 0);

  // 신생구단 창단 초기 3시즌 유예
  for (const season of [2027, 2028, 2029, 2030, 2031]) {
    const exp = makeFailing('신생', season);
    evaluateSeasonOwnerGrade(exp);
    assert.equal(exp.ownerEval!.isFired, false, `신생 ${season} 유예`);
  }
  const later = makeFailing('신생', 2032);
  evaluateSeasonOwnerGrade(later);
  assert.equal(later.ownerEval!.isFired, true, '유예 종료 후에는 일반 규칙');
  assert.deepEqual([2027, 2028, 2029].map((y) => buildInitialOwnerEval('신생', y).targetRank), [10, 9, 8]);

  // 프리게임 에디터 설정이 새 게임에 적용
  const store = createEmptyPreGameEditorStore();
  assert.equal(createNewCareer({ teamId: 'LG', seed: 1, preGameEditorStoreOverride: store }).gmDismissalDisabled, undefined);
  store.gmDismissalDisabled = true;
  assert.equal(createNewCareer({ teamId: 'LG', seed: 1, preGameEditorStoreOverride: store }).gmDismissalDisabled, true);
}

function testFaSignedPlayersExcludedFromSecondaryDraft() {
  for (const rolledOver of [false, true]) {
    const c = createNewCareer({ teamId: 'LG', gmName: '2차드래프트FA', seed: 611 });
    c.phase = 'OFFSEASON';
    if (rolledOver) {
      c.season = 2028;
      c.offseasonRolledOverSeason = 2028;
    }
    const pick = (teamId: string) =>
      Object.values(c.players)
        .filter((p) => p.teamId === teamId && isSecondaryDraftProtectEligible(c, p))
        .sort((a, b) => a.ability - b.ability);
    const kt = pick('KT');
    const [signed, oldFa, normal] = kt;
    const mine = pick('LG')[0];
    signed.signedAsFaSeason = 2028; // 이번 오프시즌 FA 계약
    oldFa.signedAsFaSeason = 2027; // 지난 오프시즌 FA 계약은 종전처럼 대상
    mine.signedAsFaSeason = 2028;
    let d = initSecondaryDraftState(c);
    assert.ok(!d.secondaryDraft!.protectedByTeam.KT!.includes(signed.id), '자동 보호 선수는 35인 명단을 차지하지 않음');
    assert.throws(() => toggleSecondaryDraftProtection(d, mine.id), /보호명단 지정 대상/);
    d = structuredClone(d);
    d.secondaryDraft!.stage = 'DRAFTING';
    d.secondaryDraft!.draftOrder = ['LG', ...d.secondaryDraft!.draftOrder.filter((x) => x !== 'LG')];
    d.secondaryDraft!.protectedByTeam.KT = [];
    d.finances.cashBalanceBillion = 100;
    const pool = getUnprotectedSecondaryDraftPool(d, 'LG').map((p) => p.id);
    assert.ok(!pool.includes(signed.id), 'FA 계약 직후 선수는 지명 불가');
    assert.ok(pool.includes(oldFa.id) && pool.includes(normal.id));
    assert.throws(() => makeUserSecondaryDraftPick(d, signed.id), /지명 가능한/);
    assert.equal(makeUserSecondaryDraftPick(d, normal.id).nextCareer.players[normal.id].teamId, 'LG');
  }
}

function testMlbPostingSeasonLimitSetting() {
  const setup = (limit?: number) => {
    const c = createNewCareer({ teamId: 'LG', gmName: '포스팅한도', seed: 612 });
    c.phase = 'OFFSEASON';
    c.currentDate = `${c.season}-11-10`;
    if (limit !== undefined) c.maxMlbPostingsPerSeason = limit;
    const stars = Object.values(c.players)
      .filter((p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && !isMilitaryServing(p.militaryStatus))
      .slice(0, 3);
    for (const p of stars) {
      p.serviceYears = 7;
      p.age = 27;
      p.ability = 92;
      p.postedThisYear = false;
      p.mlbPostingAttempted = false;
      p.postingBlockedUntilNextNov = false;
    }
    return { c, ids: stars.map((p) => p.id) };
  };
  const base = setup();
  const one = submitMlbPosting(base.c, base.ids[0]).nextCareer;
  assert.throws(() => submitMlbPosting(one, base.ids[1]), /이적 한도\(1명\)/, '기본값은 구단별 오프시즌 1명');

  const two = setup(2);
  let c = submitMlbPosting(two.c, two.ids[0]).nextCareer;
  assert.equal(evaluateMlbPostingReadiness(c.players[two.ids[1]], c).eligible, true);
  c = submitMlbPosting(c, two.ids[1]).nextCareer;
  assert.equal(getClubSeasonMlbPostingRecords(c).length, 2);
  assert.equal(evaluateMlbPostingReadiness(c.players[two.ids[2]], c).eligible, false);
  assert.throws(() => submitMlbPosting(c, two.ids[2]), /이적 한도\(2명\)/);

  // AI 구단도 구단별로 한도를 따르고, 리그 합산 한도는 없음
  const aiAttempts = (limit: number | undefined, seed: number) => {
    const { c: a } = setup(limit);
    for (const tid of ['KT', 'NC', 'KIA', '두산', '롯데', '삼성'] as const) {
      const stars = Object.values(a.players)
        .filter((p) => p.teamId === tid && p.category === '국내' && p.rosterTier === '1군' && !isMilitaryServing(p.militaryStatus))
        .slice(0, 4);
      for (const star of stars) {
        Object.assign(star, { serviceYears: 7, age: 26, ability: 94, postedThisYear: false, mlbPostingAttempted: false });
        setThreeSeasonRecord(star, a.season, '최상위');
        star.contract.yearsRemaining = 3;
      }
    }
    const before = new Set(Object.values(a.players).filter((p) => p.mlbPostingAttempted).map((p) => p.id));
    processOffseasonOtherClubMlbPostings(a, new SeededRng(seed));
    const perClub = new Map<string, number>();
    for (const p of Object.values(a.players)) {
      if (p.mlbPostingAttempted && !before.has(p.id)) perClub.set(p.teamId, (perClub.get(p.teamId) ?? 0) + 1);
    }
    return { total: [...perClub.values()].reduce((s, n) => s + n, 0), clubMax: Math.max(0, ...perClub.values()) };
  };
  const seeds = Array.from({ length: 12 }, (_, i) => i * 101 + 7);
  const normal = seeds.map((x) => aiAttempts(undefined, x));
  assert.ok(normal.every((x) => x.clubMax === 1), '구단당 1명');
  assert.ok(Math.max(...normal.map((x) => x.total)) >= 4, '여러 구단이 같은 해에 각각 포스팅');
  const raised = seeds.map((x) => aiAttempts(3, x).clubMax);
  assert.ok(Math.max(...raised) > 1 && Math.max(...raised) <= 3);

  assert.deepEqual([undefined, 0, 2.7, 99, NaN].map(normalizeMlbPostingLimit), [1, 1, 2, 10, 1]);
  const store = createEmptyPreGameEditorStore();
  assert.equal(createNewCareer({ teamId: 'LG', seed: 1, preGameEditorStoreOverride: store }).maxMlbPostingsPerSeason, undefined);
  store.maxMlbPostingsPerSeason = 4;
  assert.equal(createNewCareer({ teamId: 'LG', seed: 1, preGameEditorStoreOverride: store }).maxMlbPostingsPerSeason, 4);
}

function testRealCoachAdditions() {
  const names = [...REAL_FA_COACH_SEEDS, ...EXTRA_REAL_SCOUT_COACH_SEEDS].map((s) => s.name);
  assert.equal(new Set(names).size, names.length, '지도자 시드 이름 중복 없음');
  assert.ok(REAL_COACH_ADDITIONS_20261213.every(([, n]) => !REMOVED_REAL_COACH_NAMES.has(n)));
  const c = createNewCareer({ teamId: 'LG', gmName: '코치추가', seed: 613 });
  const added = new Set(REAL_COACH_ADDITIONS_20261213.map(([, n]) => n));
  const onStaff = new Set(Object.values(c.coaches).flat().map((x) => x.name));
  assert.ok([...added].every((n) => onStaff.has(n) !== c.faCoaches!.some((f) => f.name === n)), '구단 소속 또는 FA 중 한 곳에만 존재');
  // 기존 세이브: 이미 고용된 코치·구단 스태프는 그대로 두고 빠진 인물만 보충
  const old = structuredClone(c);
  old.faCoaches = old.faCoaches!.filter((f) => !added.has(f.name));
  const staffBefore = JSON.stringify(old.coaches);
  purgeVirtualCoachesAndBackfillRealInPlace(old);
  assert.equal(JSON.stringify(old.coaches), staffBefore);
  assert.equal(old.faCoaches!.length, c.faCoaches!.length);
  const len = old.faCoaches!.length;
  purgeVirtualCoachesAndBackfillRealInPlace(old);
  assert.equal(old.faCoaches!.length, len);
}

/** 2026.12.14-7: QC·3루·주루·트레이닝 실존 코치 추가와 FA 보직 정정 */
function testExtendedCoachAdditions1214() {
  const c = createNewCareer({ teamId: 'LG', gmName: '코치보강', seed: 1214 });
  const fa = (x: typeof c, n: string) => x.faCoaches!.find((f) => f.name === n);
  const added = ['이대현', '안상진', '이호선', '이권열', '김형우', '고정훈', '강민찬', '박정용', '서덕완', '이덕훈', '엄강훈'];
  for (const n of added) assert.ok(fa(c, n), `${n} 영입 시장 등록`);
  assert.equal(fa(c, '김재준')!.role, '3루코치');
  assert.equal(fa(c, '전상준')!.role, '주루코치');
  // 이전 버전 세이브: 새 인물은 보충, FA 보직은 정정(능력치 유지), 고용된 코치는 그대로
  const old = structuredClone(c);
  old.faCoaches = old.faCoaches!.filter((f) => !added.includes(f.name));
  const jg = fa(old, '김재준')!;
  Object.assign(jg, { role: '수비코치', careerNote: 'FA · 전 LG·삼성 내야수비·작전주루코치', ability: 83 });
  const sr = fa(old, '전상준')!;
  old.faCoaches = old.faCoaches!.filter((f) => f !== sr);
  const lgDef = old.coaches.LG.findIndex((s) => s.role === '수비코치');
  old.coaches.LG[lgDef] = { ...sr, teamId: 'LG', role: '수비코치', careerNote: '실존 · 2027 한화 퓨처스 1루·외야 수비코치 (전 NC 코치)' };
  const staff = JSON.stringify(old.coaches);
  purgeVirtualCoachesAndBackfillRealInPlace(old);
  for (const n of added) assert.ok(fa(old, n), `${n} 기존 세이브 보충`);
  assert.equal(fa(old, '김재준')!.role, '3루코치');
  assert.equal(fa(old, '김재준')!.ability, 83);
  assert.ok(fa(old, '김재준')!.subRatings);
  assert.equal(JSON.stringify(old.coaches), staff, '고용된 코치 유지');
  assert.ok(!fa(old, '전상준'), '고용된 인물 FA 중복 없음');
  const snap = JSON.stringify(old.faCoaches);
  purgeVirtualCoachesAndBackfillRealInPlace(old);
  assert.equal(JSON.stringify(old.faCoaches), snap, '다시 불러와도 동일');
}

function testExtendedCoachRoles() {
  const c = createNewCareer({ teamId: 'LG', gmName: '신규보직', seed: 614 });
  const names = (x: typeof c) => Object.values(x.coaches).flat().map((s) => s.name);
  for (const t of TEAM_IDS) for (const r of EXTENDED_COACH_ROLES) assert.equal(c.coaches[t].filter((s) => s.role === r).length, 1, `${t} ${r}`);
  assert.equal(new Set(names(c)).size, names(c).length);
  assert.ok(!c.faCoaches!.some((f) => names(c).includes(f.name)), 'FA 중복 없음');

  // 6보직 구 세이브: 기존 코치는 그대로, 신규 4보직만 추가. 이미 고용된 인물은 복제하지 않음
  const old = structuredClone(c);
  for (const t of TEAM_IDS) old.coaches[t] = old.coaches[t].filter((s) => !EXTENDED_COACH_ROLES.includes(s.role));
  old.coaches.LG.find((s) => s.role === '수비코치')!.name = '조재용';
  old.coaches.KT = old.coaches.KT.filter((s) => s.role !== '타격코치');
  old.faCoaches!.push({ ...c.coaches.KIA.find((s) => s.role === '3루코치')!, id: 'coach-fa-old', teamId: 'FA', role: '수비코치', ability: 85 });
  const before = Object.fromEntries(TEAM_IDS.map((t) => [t, JSON.stringify(old.coaches[t])]));
  ensureBenchCoachesInPlace(old);
  for (const t of TEAM_IDS) {
    assert.equal(JSON.stringify(old.coaches[t].filter((s) => !EXTENDED_COACH_ROLES.includes(s.role))), before[t], `${t} 기존 코치 유지`);
    for (const r of EXTENDED_COACH_ROLES) assert.equal(old.coaches[t].filter((s) => s.role === r).length, 1, `${t} ${r} 보충`);
  }
  assert.equal(new Set(names(old)).size, names(old).length, '동일 인물 복제 없음');
  assert.ok(!old.faCoaches!.some((f) => names(old).includes(f.name)));
  assert.equal(old.coaches.KIA.find((s) => s.role === '3루코치')!.ability, 85, '세이브 능력치 유지');
  // 해임한 자리는 다시 불러와도 자동으로 채우지 않음
  old.coaches.LG = old.coaches.LG.filter((s) => s.role !== 'QC코치');
  ensureBenchCoachesInPlace(old);
  assert.ok(!old.coaches.LG.some((s) => s.role === 'QC코치'));

  // 트레이닝코치 효과: 공석은 중립, 능력치가 높을수록 부상 위험 감소
  const lv = (ability: number | null) => {
    const x = structuredClone(c);
    x.coaches.LG = x.coaches.LG.filter((s) => s.role !== '트레이닝코치');
    if (ability !== null) x.coaches.LG.push({ ...c.coaches.LG.find((s) => s.role === '트레이닝코치')!, ability, subRatings: undefined });
    return getTrainingCoachEffect(x, 'LG');
  };
  assert.deepEqual(lv(null), { injuryRiskMult: 1, injuryDaysMult: 1, fatigueRecoveryBonus: 0 });
  assert.ok(lv(90).injuryRiskMult < lv(78).injuryRiskMult && lv(90).injuryRiskMult >= 0.85);

  // 트레이닝코치는 감독·수석 승격 영입 불가
  const trainer = c.coaches['한화'].find((s) => s.role === '트레이닝코치')!;
  const off = structuredClone(c);
  off.phase = 'OFFSEASON';
  assert.throws(
    () => recruitOtherClubCoach(off, '한화', trainer.id, { targetRole: '감독', years: 2, annualSalaryBillion: 3, signingBonusBillion: 0, replaceExisting: true }),
    /동일 보직/
  );
  const fa = c.faCoaches!.find((f) => f.role === '주루코치')!;
  const hired = hireFaCoach(c, fa.id, { years: 2, annualSalaryBillion: 1, signingBonusBillion: 0, replaceExisting: true }).nextCareer;
  assert.equal(hired.coaches.LG.find((s) => s.role === '주루코치')!.name, fa.name);
  assert.equal(hired.coaches.LG.length, COACH_ROLES.length);
}

function testBullpenRotationAndRoleRank() {
  // 1군 30명 등록으로 '출장 제외'가 된 불펜 투수도 자동 진행 중 교대로 등판
  let c = createNewCareer({ teamId: 'LG', gmName: '불펜테스트', seed: 515 });
  c.phase = 'REGULAR_SEASON';
  const farm = Object.values(c.players)
    .filter((p) => p.teamId === 'LG' && p.rosterTier === '2군' && p.role === '투수' && p.position !== 'SP' && !p.injury && p.category === '국내' && p.militaryStatus !== '복무 중')
    .sort((a, b) => b.ability - a.ability)
    .slice(0, 2);
  for (const f of farm) c = callUpPlayer(c, f.id);
  const closer = Object.values(c.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.pitchRole === '마무리')!;
  const pen = () => Object.values(c.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.role === '투수' && !c.teams.LG.rotationOrder.includes(p.id));
  const manualOut = pen().find((p) => p.pitchRole === '추격조' || p.pitchRole === '중간계투')!;
  c.players[closer.id].gameDayActive = false;
  c = updateRosterPlacement(c, manualOut.id, { gameDayActive: false });
  const startIds = pen().map((p) => p.id);
  for (let i = 0; i < 45; i++) {
    c = simulateNextRegularGame(c).nextCareer;
    const active = Object.values(c.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.gameDayActive).length;
    assert.ok(active <= 28, `출장 정원 28명 유지 (${active})`);
  }
  const g = (id: string) => (c.players[id].stats as PitcherStats).G ?? 0;
  assert.ok(g(closer.id) >= 5, `마무리 등판 (${g(closer.id)})`);
  assert.equal(g(manualOut.id), 0, '단장이 직접 제외한 투수는 자동으로 넣지 않음');
  for (const id of startIds) {
    if (id === manualOut.id || c.players[id].injury || c.players[id].rosterTier !== '1군') continue;
    assert.ok(g(id) >= 1, `${c.players[id].name} 미등판`);
  }

  // 보직별 순위 = 같은 보직 안에서의 불펜 순번
  const plan = buildRealisticPitchingPlan(structuredClone(c), 'LG', c.gamesPlayed + 1, c.currentDate ?? '2027-06-01', {
    isPostseason: false,
    isOnNationalDuty: () => false,
  });
  const seen = new Map<string, number>();
  for (const id of c.teams.LG.bullpenOrder) {
    const role = normalizeBullpenRole(c.players[id].pitchRole);
    assert.equal(plan.bullpenRoleRank![id], seen.get(role) ?? 0);
    seen.set(role, (seen.get(role) ?? 0) + 1);
  }
}

function testVerifiedPitcherVelocity() {
  const career = createNewCareer({ teamId: 'KIA', gmName: '구속', seed: 22 });
  for (const [id, v] of Object.entries({
    ...VERIFIED_PITCHER_VELOCITY,
    ...USER_PROVIDED_PITCHER_VELOCITY,
    ...MEASURED_PITCHER_VELOCITY_OVERRIDES,
  })) {
    const p = Object.values(career.players).find((x) => x.permanentId === id || x.id === id);
    assert.ok(p, `${v.name} must exist`);
    assert.equal(p.name, v.name);
    assert.equal(p.ootpRatings?.pitching?.avgVelocityKmh, v.avg, `${v.name} must use the verified average velocity`);
    assert.ok(p.ootpRatings!.pitching!.maxVelocityKmh >= v.avg + 2.8);
  }
  const find = (name: string) => Object.values(career.players).find((x) => x.name === name && x.teamId === 'KIA')!;
  const setVelo = (name: string, avg: number, max: number) => {
    const p = find(name);
    p.verifiedVelocityApplied = undefined;
    p.verifiedVelocityVersion = undefined;
    Object.assign(p.ootpRatings!.pitching!, { avgVelocityKmh: avg, maxVelocityKmh: max });
    Object.assign(p.pitchRepertoire!, { avgVelocityKmh: avg, maxVelocityKmh: max });
    return p;
  };
  // 기존 세이브: 훈련으로 +1.0km/h 오른 선수는 성장분을 유지한 채 보정, 재실행해도 중복 적용 없음
  const jeon = setVelo('전상훈', 148.8, 153.5);
  // 에디터로 구속을 직접 바꾼 선수는 그대로 유지
  const cho = setVelo('조상욱', 155.0, 160.0);
  cho.ootpRatings!.userEdited = true;
  // 1차만 반영된 세이브(-9 패치)는 2차 차이만, 1차도 안 된 세이브는 1·2차를 이어서 반영
  const sung = setVelo('성영태', 145.4, 150.2);
  sung.verifiedVelocityApplied = true;
  const neil = setVelo('네이르', 148.9, 154.0);
  const moon = Object.values(career.players).find((x) => x.name === '문동준')!;
  moon.verifiedVelocityApplied = undefined;
  moon.verifiedVelocityVersion = undefined;
  Object.assign(moon.ootpRatings!.pitching!, { avgVelocityKmh: 154.2, maxVelocityKmh: 160.1 });
  const won = Object.values(career.players).find((x) => x.name === '구창준')!;
  won.verifiedVelocityApplied = undefined;
  won.verifiedVelocityVersion = undefined;
  Object.assign(won.ootpRatings!.pitching!, { avgVelocityKmh: 145.8, maxVelocityKmh: 151.5 });
  ensureFranchiseState(career);
  ensureFranchiseState(career);
  assert.equal(jeon.ootpRatings!.pitching!.avgVelocityKmh, 143.4);
  assert.equal(jeon.pitchRepertoire!.avgVelocityKmh, 143.4);
  assert.equal(jeon.ootpRatings!.pitching!.maxVelocityKmh, 148.1);
  assert.equal(cho.ootpRatings!.pitching!.avgVelocityKmh, 155.0);
  assert.equal(sung.ootpRatings!.pitching!.avgVelocityKmh, 144.4, '-9 save keeps +0.5 growth and gets only the later batches');
  assert.equal(neil.ootpRatings!.pitching!.avgVelocityKmh, 146.6);
  assert.equal(moon.ootpRatings!.pitching!.avgVelocityKmh, 151);
  assert.equal(moon.ootpRatings!.pitching!.maxVelocityKmh, 160.1, 'known top speed is kept');
  assert.equal(won.ootpRatings!.pitching!.avgVelocityKmh, 142.8, 'pre -9 save applies both batches in order');
}

function testAiCompetitiveDevelopmentalConversion() {
  const c = createNewCareer({ teamId: 'LG', gmName: '육성전환', seed: 9021 });
  c.phase = 'REGULAR_SEASON';
  const run = (gamesPlayed: number, seriesIndex: number) => {
    const n = structuredClone(c);
    n.gamesPlayed = gamesPlayed;
    n.currentSeriesIndex = seriesIndex;
    for (const tid of ['KIA', 'LG'] as TeamId[]) {
      const spare = Object.values(n.players).find((p) => p.teamId === tid && p.rosterTier === '2군' && p.category === '국내')!;
      spare.rosterTier = 'FA';
      const dev =
        Object.values(n.players).find((p) => p.teamId === tid && p.rosterTier === '육성') ??
        Object.values(n.players).find((p) => p.teamId === tid && p.rosterTier === '2군' && p.category === '국내')!;
      dev.rosterTier = '육성';
      dev.ability = 60;
      dev.potential = 68;
      dev.futuresStats = { ...dev.futuresStats!, G: 20, outs: 40 };
    }
    return processCoachDevelopmentalDecisionsInPlace(n, getTeamRetiredNumbers).converted;
  };
  const may = run(48, 16);
  assert.ok(may.some((x) => x.teamId === 'KIA'), 'AI club must sign a futures-competitive developmental player');
  assert.ok(!may.some((x) => x.teamId === 'LG'), 'user club must stay under GM control');
  assert.equal(run(6, 2).length, 0, 'no conversion before May 1');
}

function testUlsanRealRatingsAndAiForeignSigning() {
  const c = createNewCareer({ teamId: 'LG', gmName: '울산외인', seed: 3101 });
  const uw = c.ulsanWhales!;
  const by = (id: string) => uw.roster.find((p) => p.id === id)!;
  // 실제 2026 성적 순서와 능력치가 맞아야 함 (.288 김서완 > .153 신준욱, 선발 나가 > ERA 6점대 남후)
  assert.ok(by('ulsan-kim-seowon').ability > by('ulsan-shin-junwoo').ability);
  assert.ok(by('ulsan-naga-yuto').ability > by('ulsan-nam-ho').ability);
  assert.equal(by('ulsan-naga-yuto').pitchRole, '선발');

  // 울산 소속 선수 사진: 선수별 파일 존재, 중복 없음 / 사진 없는 선수는 실루엣
  const photos = uw.roster.map((p) => getUlsanPortraitPath(p)).filter((u): u is string => u !== null);
  const virtualPhotos = Object.keys(ULSAN_VIRTUAL_FOREIGN_PHOTOS).map(
    (name) => getUlsanPortraitPath({ id: 'ulsan-vf-2028-1', name })!
  );
  assert.equal(photos.length, 24);
  assert.equal(new Set([...photos, ...virtualPhotos]).size, 38);
  for (const f of VIRTUAL_ASIAN_FOREIGN_NAMES) assert.ok(ULSAN_VIRTUAL_FOREIGN_PHOTOS[f.name], f.name);
  assert.equal(getUlsanPortraitPath({ id: 'ulsan-v-2028-1', name: '남후' }), null);
  // 가상 리그 전환(2026-12-18): 번들 사진(public/portraits)을 저장소 밖으로 옮긴 경우 파일·표시 사진 확인은 건너뜀
  if (existsSync('public/portraits')) {
  for (const u of [...photos, ...virtualPhotos]) assert.ok(existsSync(`public${u}`), u);

  assert.ok(decodeURIComponent(resolvePlayerPortraitSync(c.players['D2027-015']).src).includes('/KT/최지문.png'));
  // 이적·지명 뒤에도 울산에서 쓰던 본인 사진 유지 (재이적·FA 포함)
  const anyPlayer = Object.values(c.players).find((p) => p.teamId === '키움')!;
  for (const up of [...uw.roster, { id: 'ulsan-vf-2028-3', name: '다카기 렌' }]) {
    const path = getUlsanPortraitPath(up);
    if (!path) continue;
    for (const rosterTier of ['1군', 'FA'] as const) {
      const moved = { ...anyPlayer, id: `kbo-from-ulsan-${up.id}-2027`, name: up.name, rosterTier, licensedPhotoUrl: undefined };
      assert.ok(resolvePlayerPortraitSync(moved).src.endsWith(path), `${up.name} 이적 후 사진`);
    }
  }
  for (const up of uw.roster.filter((p) => !p.hasKboDraftHistory && !p.isForeign && getUlsanPortraitPath(p))) {
    assert.equal(ULSAN_DRAFTEE_PHOTO_IDS[up.name], up.id, up.name);
    const drafted = { ...anyPlayer, id: 'draft-x', name: up.name, rookieInfo: { school: '울산 웨일즈 (드래프트 참가)' } as never };
    assert.ok(resolvePlayerPortraitSync(drafted).src.endsWith(getUlsanPortraitPath(up)!), `${up.name} 지명 후 사진`);
  }
  }

  // 기존 세이브: 2027 시즌은 1회 반영, 이적 선수는 유지 / 이후 시즌은 그대로
  const old = structuredClone(c);
  delete old.ulsanWhales!.ratingRevision;
  const suin = old.ulsanWhales!.roster.find((p) => p.id === 'ulsan-kim-suin')!;
  const dogyu = old.ulsanWhales!.roster.find((p) => p.id === 'ulsan-kim-dogyu')!;
  suin.ability = 65;
  dogyu.ability = 71;
  dogyu.transferredToTeamId = 'KT';
  const later = structuredClone(old);
  later.season = 2028;
  applyUlsanRatingRevisionInPlace(old);
  assert.equal(suin.ability, by('ulsan-kim-suin').ability);
  assert.equal(dogyu.ability, 71);
  suin.ability = 60;
  applyUlsanRatingRevisionInPlace(old);
  assert.equal(suin.ability, 60, '두 번째 실행에서는 바뀌지 않아야 함');
  applyUlsanRatingRevisionInPlace(later);
  assert.equal(later.ulsanWhales!.roster.find((p) => p.id === 'ulsan-kim-suin')!.ability, 65);

  // 시즌 중: 장기 부상 아시아쿼터 투수가 있으면 AI 구단이 울산 외국인으로 교체
  c.phase = 'REGULAR_SEASON';
  const asia = (tid: TeamId) =>
    Object.values(c.players).filter(
      (p) => p.teamId === tid && p.category === '아시아쿼터' && !['은퇴', '해외이적', 'FA', '제외후보'].includes(p.rosterTier)
    );
  const before = asia('LG').map((p) => p.id);
  for (const p of Object.values(c.players)) {
    if (p.category === '아시아쿼터' && p.role === '투수') {
      p.injury = { name: '팔꿈치 부상', severity: '중상', daysRemaining: 90 } as unknown as typeof p.injury;
    }
  }
  const rng = new SeededRng(5);
  // 국내 선수가 AI 몫을 먼저 채우지 않게 하고, 낮은 교체 확률(6%)에도 결과가 운에 좌우되지 않도록 충분히 반복
  for (const p of uw.roster) if (!p.isForeign) p.ability = 55;
  for (let g = 30; g <= 330; g++) {
    c.gamesPlayed = g;
    simulateUlsanWhalesFuturesStats(c, rng, '2027-06-10', 2, 1);
  }
  const foreignMoves = uw.transferHistory.filter((h) => h.isForeign);
  assert.ok(foreignMoves.length >= 1, 'AI 구단이 울산 외국인을 영입해야 함');
  assert.ok(uw.transferHistory.filter((h) => !h.id.startsWith('uw-tx-real-')).length <= 3, '사용자 몫 이적 한도 2명은 남겨야 함');
  for (const h of foreignMoves) {
    assert.notEqual(h.toTeamId, 'LG');
    assert.ok(h.transferFeeBillion <= 1.35 + 0.001);
    const roster = asia(h.toTeamId);
    assert.equal(roster.length, 1, '아시아쿼터 한도 유지');
    assert.equal(roster[0].name, h.playerName);
    assert.equal(roster[0].contract.currency, 'USD');
  }
  assert.deepEqual(asia('LG').map((p) => p.id), before, '사용자 구단 선수는 바뀌지 않아야 함');
}

async function testSaveRecoveryFromBackup() {
  // 비어 있는 경기 항목이 있어도 항상 올바른 JSON으로 저장되어야 함
  const odd = { careerId: 'x', gamesLedger: [undefined, { gameId: 'g1' }], players: {} } as unknown as CareerSave;
  assert.equal((await serializeCareerInSlices(odd)).join(''), JSON.stringify(odd));

  const g = globalThis as Record<string, unknown>;
  const prevLocalStorage = g.localStorage;
  const mockLs = new MockLocalStorage(20 * 1024 * 1024);
  g.localStorage = mockLs;
  __resetStorageMemoryCacheForTests();
  try {
    let c = createNewCareer({ teamId: 'LG', gmName: '복구시험', seed: 91 });
    const id = c.careerId;
    assert.equal(saveAutoCareer(c).ok, true);
    for (let i = 1; i <= 3; i++) {
      const prev = c;
      c = { ...c, gamesPlayed: i, updatedAt: new Date(Date.now() + i).toISOString() };
      assert.equal(saveAutoCareer(c, prev).ok, true);
    }
    const slotKey = `kbo_gm_2026_slot_v2_${id}`;

    // 정상 저장본은 그대로 불러옴
    __resetStorageMemoryCacheForTests();
    const normal = await loadCareerWithRecovery(id);
    assert.equal(normal.career?.gamesPlayed, 3);
    assert.equal(normal.recoveredFromBackup, false);

    // 본 저장본이 손상되면 최신 자동 백업으로 복구하고, 저장소 내용은 건드리지 않음
    const broken = mockLs.getItem(slotKey)!.slice(0, 5000);
    mockLs.setItem(slotKey, broken);
    __resetStorageMemoryCacheForTests();
    const recovered = await loadCareerWithRecovery(id);
    assert.equal(recovered.career?.gamesPlayed, 2, '가장 최근 자동 백업으로 복구되어야 함');
    assert.equal(recovered.career?.careerId, id);
    assert.equal(recovered.recoveredFromBackup, true);
    assert.equal(mockLs.getItem(slotKey), broken);

    const missing = await loadCareerWithRecovery('career_missing');
    assert.equal(missing.career, null);
  } finally {
    __resetStorageMemoryCacheForTests();
    g.localStorage = prevLocalStorage;
  }
}

/** 투타겸업 선수: 사용자가 벤치에 두면 비등판일 DH로 나오지 않고, 선발 등판일과 AI 구단 기용은 기존대로 유지 */
function testBenchedTwoWayPlayerIsNotForcedToDh(): void {
  for (const userTeam of ['키움', 'LG'] as TeamId[]) {
    const c = createNewCareer({ teamId: userTeam, gmName: '겸업벤치', seed: 3201, skipPreGameEditor: true });
    const twp = Object.values(c.players).find((p) => p.teamId === '키움' && p.isTwoWay)!;
    Object.assign(twp, { twoWayMode: 'AUTO_DUAL', rosterTier: '1군', gameDayActive: true, ability: 90, potential: 95, fatigue: 0, injury: null });
    const t = c.teams['키움'];
    t.lineupOrder = t.lineupOrder.filter((id) => id !== twp.id);
    assert.equal(t.lineupOrder.length, 9);
    const opp = c.players[c.teams['두산'].rotationOrder[0]];
    const build = (ownStarterId: string) =>
      buildRealisticGameLineupAndBench(c, '키움', '두산', opp, 5, {
        isPostseason: false,
        ownStarter: c.players[ownStarterId],
        isOnNationalDuty: () => false,
        getPerfDelta: () => 0,
        rng: new SeededRng(7),
      }).starters.find((x) => x.player.id === twp.id);
    const otherStarter = t.rotationOrder.find((id) => id !== twp.id)!;
    if (userTeam === '키움') assert.equal(build(otherStarter), undefined, '사용자가 벤치에 둔 투타겸업 선수는 DH로 나오면 안 됨');
    else assert.equal(build(otherStarter)?.position, 'DH', 'AI 구단의 투타겸업 DH 기용은 유지');
    assert.equal(build(twp.id)?.position, 'DH', '선발 등판일에는 투수 겸 DH 유지');
  }
}

function testRosterAudit20261213(): void {
  const check = (c: CareerSave) => {
    for (const m of AUDIT_MILITARY_SERVING) {
      const p = c.players[m.id];
      assert.equal(p.name, m.name);
      assert.equal(p.rosterTier, '대기', m.name);
      assert.equal(p.militaryStatus, '복무 중', m.name);
      const t = c.teams[p.teamId];
      for (const o of [t.lineupOrder, t.rotationOrder, t.bullpenOrder, t.benchOrder]) assert.ok(!o.includes(m.id));
    }
    for (const id of ['v15-0379', 'v15-0167', 'v15-0375']) assert.equal(c.players[id].rosterTier, '은퇴');
    for (const id of ['v15-0386', 'v15-0425']) assert.equal(c.players[id].rosterTier, 'FA');
    assert.equal(c.players['2026-SSG-57'].teamId, '삼성');
    for (const [id, rec] of Object.entries(AUDIT_OFFICIAL_RECORDS)) {
      assert.equal(c.players[id].careerStats?.G ?? 0, rec.career.G, `${id} 통산 경기`);
    }
    assert.equal(c.players['v15-0199'].ability, 70);
    assert.equal(c.players['2026-WO-2'].school, '경남고');
    const seen = new Set<string>();
    for (const p of Object.values(c.players)) {
      assert.ok(p.potential >= p.ability);
      if (p.uniformNumber == null || ['FA', '은퇴', '해외이적', '제외후보'].includes(p.rosterTier)) continue;
      const key = `${p.teamId}-${p.uniformNumber}`;
      assert.ok(!seen.has(key), `등번호 중복 ${key} ${p.name}`);
      seen.add(key);
    }
    for (const tid of TEAM_IDS) {
      assert.equal(c.teams[tid].lineupOrder.length, 9);
      assert.equal(c.teams[tid].rotationOrder.length, 5);
    }
  };
  const fresh = createNewCareer({ teamId: '롯데', gmName: '명단점검', seed: 3301, skipPreGameEditor: true });
  check(fresh);

  // 한 번 반영된 뒤 게임 안에서 바뀐 신분·능력치는 다시 불러와도 유지
  const again = cloneCareerState(fresh);
  Object.assign(again.players['v15-0386'], { rosterTier: '2군', teamId: '롯데' });
  again.players['v15-0199'].ability = 61;
  sanitizeCareerOvrPotInPlace(again);
  assert.equal(again.players['v15-0386'].rosterTier, '2군');
  assert.equal(again.players['v15-0199'].ability, 61);

  // 정정 전 세이브: 1회 반영 / 이후 시즌 세이브는 소속·병역 유지 / 에디터 수정 선수 제외
  const revert = (season: number) => {
    const c = cloneCareerState(fresh);
    c.season = season;
    for (const p of Object.values(c.players)) p.ratingAdjustmentIds = (p.ratingAdjustmentIds ?? []).filter((x) => !x.startsWith('audit-'));
    Object.assign(c.players['v15-0010'], { rosterTier: '1군', militaryStatus: '미확인', militaryEnlistDate: undefined, militaryDischargeDate: undefined, militaryEnlistedSeason: undefined });
    c.teams.LG.bullpenOrder[0] = 'v15-0010';
    return c;
  };
  const old = revert(2027);
  sanitizeCareerOvrPotInPlace(old);
  assert.equal(old.players['v15-0010'].rosterTier, '대기');
  assert.ok(!old.teams.LG.bullpenOrder.includes('v15-0010'));
  assert.equal(old.teams.LG.bullpenOrder.length, fresh.teams.LG.bullpenOrder.length);
  const later = revert(2029);
  sanitizeCareerOvrPotInPlace(later);
  assert.equal(later.players['v15-0010'].rosterTier, '1군');
  const edited = revert(2027);
  edited.editorOriginals = { players: { 'v15-0010': cloneCareerState(fresh).players['v15-0010'] } } as unknown as CareerSave['editorOriginals'];
  sanitizeCareerOvrPotInPlace(edited);
  assert.equal(edited.players['v15-0010'].rosterTier, '1군');
}

async function runSystemPatchTests() {  testRotationLineupBullpenReordering();
  console.log('[PASS] 1. Starting Rotation (1~5), Lineup (1~9), Bullpen Drag/Direct Reordering & Turn Preservation');

  testMultiYearFaLimitAndSeasonRollover();
  console.log('[PASS] 2. Multi-Year FA Contract & 2027->2028 Single-Season Limit Reset');

  testTenConsecutiveSeasons2027To2037();
  console.log('[PASS] 3. Continuous 10-Season Career Progression (2027 -> 2037)');

  testRepeated100PlusSavesAndFailureProtection();
  console.log('[PASS] 4. 110+ Repeated Saves, Manual/Auto Separation, Max 3 Backups & Failure Protection');

  testLegacySaveCompatibilityAndExportImport();
  console.log('[PASS] 5. Legacy Save Compatibility, Export/Import & Zero Data Loss');

  testReal2027ForeignAndAsiaQuotaRosters();
  console.log('[PASS] 6. 2027 Real-Life 10-Club Foreign & Asia Quota Rosters');

  testRealistic2027FaMarketCalibration();
  console.log('[PASS] 7. 2027 Real-Life KBO FA Market & Salary Scale Calibration');

  testAuditBugfixRegressions();
  console.log('[PASS] 8. 2027 Comprehensive Bugfix Regression Suite (Foreign Cap, Migrations, Portraits, Storage)');

  testMilitarySangmuScreeningAndActiveDuty();
  console.log('[PASS] 9. Sangmu Applicant-Only Screening & Immediate Active-Duty Enlistment');

  testEditorTeamNameEdit();
  console.log('[PASS] 10. GM Editor Team Name Edit / Undo');

  testBalancePatchFranchiseTradeAndInvestments();
  console.log('[PASS] 11. Own Franchise Star Trade, Trade-Request Value Floor & Club Investment Programs');

  testSeasonBudgetNoCarryOver();
  console.log('[PASS] 12. Season Operating Budget (No Cash Carry-Over, Parent Return, Change Limit, Legacy Conversion)');

  testTradedInPlayerGameDayActiveSwap();
  console.log('[PASS] 13. Traded-In / Called-Up Player Gets Game-Day Slot (28 Active Cap Kept)');

  testReserveExclusionsAndLateFaSignings();
  console.log('[PASS] 14. 2027 Reserve-List Exclusions, 김민승 Retired→Coach, NC Pitching Coach & 김태국·전병욱 FA (New Game + Save Migration)');

  testGmInaugurationChoices();
  console.log('[PASS] 15. Interactive GM Inauguration Choices (One-Time Apply, Small Effects, Titles)');

  testUlsanWhales2027RealRoster();
  testUlsanWhalesRealProfiles();
  testGoldenGloveUsesActualPosition();
  testLineupRestAndDevelopmentalRatings();
  console.log('[PASS] 16. Ulsan Whales 2027 Real Roster (Foreign Re-signings, Rookies, Save Migration Keeps Transfers)');

  testRookieDraftProEntryOvr();
  console.log('[PASS] 17. Rookie Draft Pro-Entry OVR (Lower OVR, POT Preserved, One-Time Save Migration)');

  testDraftNightCinematicData();
  console.log('[PASS] 18. Draft Night Cinematic Data (Round 1 Only, Overall Pick Order, Real Stats, Fog Respect)');

  testInjuryDemotedPlayerAutoRecall();
  console.log('[PASS] 19. Injury-Demoted Player Auto Recall After Healing (10-Day Rule, Roster Caps) + Player Trade History');

  testGmDismissalProtection();
  console.log('[PASS] 20. GM Dismissal Protection (Editor Mode, Expansion 3-Season Grace, Revoke Existing Firing)');

  testFaSignedPlayersExcludedFromSecondaryDraft();
  testMlbPostingSeasonLimitSetting();
  testRealCoachAdditions();
  testExtendedCoachAdditions1214();
  testExtendedCoachRoles();
  console.log('[PASS] FA 2nd-Draft Auto Protection, MLB Posting Limit Setting & Real Coach Additions');
  testBullpenRotationAndRoleRank();
  console.log('[PASS] 21. Bullpen Game-Day Rotation (No Season-Long Idle Reliever) & Per-Role Rank');

  testVerifiedPitcherVelocity();
  console.log('[PASS] 22. Verified Pitcher Velocity (New Game, One-Time Save Migration, Growth & Editor Edits Kept)');

  testFirstTeamRegisteredAndActiveLimits();
  console.log('[PASS] 23. 1st-Team Limits Unified (30/28 · Sept 34/32): Auto-Rebalance, User & AI Clubs');

  testFullRecoveryRequiresNoRemainingDays();
  console.log('[PASS] 24. Full Recovery Approval Requires 0 Remaining Days');

  await testSaveSlicesAndStandingsCache();
  console.log('[PASS] 25. Sliced Save Serialization, Shared Game Records & Standings Cache');

  testOverseasClubMovesAreRare();
  console.log('[PASS] 26. Overseas Players Rarely Change MLB Clubs');

  testAiClubTradesAndCapGrowth();
  console.log('[PASS] 27. AI Inter-Club Trades & Salary Cap Growth');

  testAiCompetitiveDevelopmentalConversion();
  console.log('[PASS] 28. AI Clubs Convert Futures-Competitive Developmental Players (May 1 Rule, User Club Untouched)');
  testUlsanWhalesSeasonOperation();
  console.log('[PASS] 29. Ulsan Whales Season Operation (Development, Refill, Usage, Released KBO Players Return)');
  testUlsanRealRatingsAndAiForeignSigning();
  console.log('[PASS] 31. Ulsan Real 2026 Ratings & AI Clubs Signing Ulsan Foreigners');
  await testSaveRecoveryFromBackup();
  console.log('[PASS] 30. Damaged Save Slot Recovers From Latest Auto Backup');
  testBenchedTwoWayPlayerIsNotForcedToDh();
  console.log('[PASS] 32. Benched Two-Way Player Is Not Forced Into The DH Spot (User Club)');
  testRosterAudit20261213();
  console.log('[PASS] 33. 2026-12-13 Roster Audit (Military, Departures, Records, Ratings, One-Time Save Migration)');

  console.log('ALL SYSTEM PATCH VERIFICATION TESTS PASSED');
}

await runSystemPatchTests();
