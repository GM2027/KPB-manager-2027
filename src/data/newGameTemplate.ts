import {
  ensureAmateurAndOverseasStateInPlace,
  integrateAmateurAndOverseasIntoDraftCandidates,
} from '../engine/amateurOverseasEngine';
import { DIFFICULTY_CONFIG, ensureDeepFranchiseState } from '../engine/deepFranchise';
import { applyPreGameEditorStoreToNewCareerInPlace } from '../engine/editorEngine';
import { applyRosterPatchToCareerInPlace } from '../engine/rosterPatchEngine';
import { syncFaCompetitionMarketInPlace } from '../engine/faCompetitionEngine';
import { ensureFranchiseState } from '../engine/franchiseSystems';
import { applyVerifiedPitcherVelocityInPlace } from './kboVerifiedVelocity';
import { syncSeasonRookieEligibilityInPlace } from '../engine/kboAwardsEngine';
import { buildInitialPlayerTeamHistory, ensureLeagueLifeStateInPlace, fillMissingPastClubsInPlace } from '../engine/leagueLifeEngine';
import { ensureStadiumSystemInPlace } from '../engine/stadiumManagementEngine';
import { reconcileAllTeamsLineupPositionsInPlace } from '../engine/lineupValidationEngine';
import { optimizeBattingLineup } from '../engine/lineupOptimizer';
import { ensureGlobalPlayerRegistryInPlace } from '../engine/playerRegistry';
import { generateRegularSeasonSchedule } from '../engine/schedule';
import {
  ensureSpecialFuturesRosters,
  injectUndraftedUlsanPlayersIntoDraft,
} from '../engine/specialFuturesEngine';
import { loadPreGameEditorStore } from '../storage/editorStorage';
import type { RosterPatchPackage } from '../engine/rosterPatchEngine';
import { getActiveRosterPatch } from '../storage/rosterPatchStorage';
import { CareerSave, GameDifficulty, Player, PreGameEditorStore, TeamId } from '../types/kbo';
import { createFreshDraftState } from './draftPool';
import { DEFAULT_INVESTMENTS, TEAM_STARTING_CASH_BILLION } from './financesData';
import {
  generateVirtualForeignMarket,
  HISTORICAL_BASELINE_CHAMPIONS,
  INITIAL_VIRTUAL_DRAFT_ORDER_2028,
  KBO_TEAMS,
  TEAM_IDS,
} from './kboTeams';
import { sanitizePlayerAgeAndServiceYearsInPlace } from './playerMetadata';
import { buildReal2026SeasonHistorySummary } from './real2026SeasonArchive';
import { applyRealisticOpeningLineupsInPlace } from './realisticOpeningLineups';
import { buildAll10TeamsFromV18Dataset, sanitizeCareerOvrPotInPlace } from './v18Importer';

/** 창단 모드용: 새로 만드는 제11구단의 이름·로고·선수단을 덮어쓰는 항목은 빼고 적용 */
function withoutExpansionClub(patch: RosterPatchPackage): RosterPatchPackage {
  const { 신생: _team, ...teams } = patch.teams;
  const { 신생: _logo, ...clubLogos } = patch.clubLogos;
  return {
    ...patch,
    teams,
    clubLogos,
    players: patch.players.map((p) => (p.teamId === '신생' ? { ...p, teamId: undefined } : p)),
    coaches: patch.coaches.filter((c) => c.teamId !== '신생'),
  };
}

export function createNewCareer(params: {
  teamId: TeamId;
  gmName?: string;
  seed?: number;
  difficulty?: GameDifficulty;
  editorEnabled?: boolean;
  skipPreGameEditor?: boolean;
  preGameEditorStoreOverride?: PreGameEditorStore;
  /** 제11구단 창단 커리어의 바탕 리그로 생성 */
  forExpansion?: boolean;
}): CareerSave {
  const {
    teamId,
    gmName,
    seed = Date.now() % 1000000,
    difficulty = '어려움',
    editorEnabled = false,
    skipPreGameEditor = false,
    preGameEditorStoreOverride,
    forExpansion = false,
  } = params;
  const { players, teams, coaches, faCoaches, v18Summary } = buildAll10TeamsFromV18Dataset();

  // For a fresh new career, coaches start unconfirmed until STAFF step (or user confirms/changes them)
  coaches[teamId] = coaches[teamId].map((c) => ({ ...c, confirmed: false }));

  // 2027시즌 예상 정규시즌 일정 생성 (2027년 3월 27일 토요일 개막 기준, 공식 일정 가져오기 시 덮어쓰기 가능)
  const schedule = generateRegularSeasonSchedule(seed, '2027-03-27');
  const nowIso = new Date().toISOString();
  const teamInfo = KBO_TEAMS[teamId];
  const startingCash = TEAM_STARTING_CASH_BILLION[teamId];

  const created: CareerSave = {
    careerId: `career_${teamId}_${Date.now()}`,
    label: `${teamInfo.name} 2027 · 새 커리어`,
    version: 'v21.2027',
    databaseVersion: 'v50_2027_fill_vacant_foreign_slots',
    lockedHistoricalSeasons: [2026],
    isPreservedMaster: false,
    isArchived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    gmName: gmName?.trim() || '단장',
    playerTeamId: teamId,
    season: 2027,
    currentDate: '2027-01-01',
    scheduleSource: 'PROJECTED',
    draftCompletedSeasons: [2027],
    draftClassYear: 2028,
    foreignReplacementsUsedByTeam: {},
    franchiseReevalLog: [],
    postponedRainoutGames: [],
    phase: 'INTRO',
    difficulty,
    editorEnabled,
    editorHistory: [],
    editorOriginals: {},
    seed,
    rngState: seed,
    gamesPlayed: 0,
    totalRegularGames: 144,
    currentSeriesIndex: 0,
    schedule,
    teams,
    players,
    coaches,
    faCoaches,
    gamesLedger: [],
    finances: {
      krwUnpaidBillion: 0,
      usdUnpaid: 0,
      krwCashPaidBillion: 0,
      usdCashPaid: 0,
      cashBalanceBillion: startingCash,
      startingCashBillion: startingCash,
      perazaContractNote: '미확정',
      seasonRevenueBillion: 0,
      seasonExpenseBillion: 0,
      signingBonusPaidBillion: 0,
      optionBonusPaidBillion: 0,
      compensationPaidBillion: 0,
      compensationReceivedBillion: 0,
      deadMoneyPaidBillion: 0,
      deadMoneyEntries: [],
      cumulativeDeficitBillion: 0,
      consecutiveDeficitSeasons: 0,
      spendingFrozenReason: null,
      ticketRevenueBillion: 0,
      uniformRevenueBillion: 0,
      sponsorRevenueBillion: 0,
      sponsor: null,
      investments: { ...DEFAULT_INVESTMENTS },
      obligations: [],
    },
    injuryLogs: [],
    growthLogs: [],
    transactionLogs: [
      {
        id: `tx-init-${Date.now()}`,
        date: '2027-01-01',
        type: '엔트리',
        teamId,
        summary: `${teamInfo.name} 2027시즌 신임 단장 취임 (v18 DB ${v18Summary.totalPlayers}명 · 2027-01-01 개시 · 난이도: ${(DIFFICULTY_CONFIG[difficulty] ?? DIFFICULTY_CONFIG['어려움']).shortLabel})`,
      },
    ],
    // 2027 신인(110명)은 v18 DB에 이미 반영되어 있으므로 2027년 9월 실시 최초 가상 드래프트(2028)는 2026 최종 순위 역순으로 편성
    draftState: createFreshDraftState(2028, seed, INITIAL_VIRTUAL_DRAFT_ORDER_2028),
    postingRecords: [],
    postseason: {
      active: false,
      currentRound: 'NONE',
      standingsSeed: [],
      seriesHistory: [],
      currentSeries: null,
      champion: null,
    },
    awardsHistory: [],
    seasonHistory: [buildReal2026SeasonHistorySummary(teamId)],
    championHistory: HISTORICAL_BASELINE_CHAMPIONS.map((c) => ({ ...c })),
    virtualForeignMarket: generateVirtualForeignMarket(2027, seed),
    lastSeriesReport: null,
    warnings: [],
  };
  ensureFranchiseState(created);
  ensureDeepFranchiseState(created);
  ensureSpecialFuturesRosters(created);
  ensureAmateurAndOverseasStateInPlace(created);
  created.draftState.candidates = integrateAmateurAndOverseasIntoDraftCandidates(
    created,
    created.draftState.candidates,
    created.draftState.season
  );
  injectUndraftedUlsanPlayersIntoDraft(created, created.draftState);
  ensureGlobalPlayerRegistryInPlace(created);
  // ensureFranchiseState 이후에 합류한 육성선수에게도 실제 평균 구속 반영
  for (const p of Object.values(created.players)) applyVerifiedPitcherVelocityInPlace(p, false, true);
  ensureLeagueLifeStateInPlace(created);
  ensureStadiumSystemInPlace(created);
  sanitizePlayerAgeAndServiceYearsInPlace(created.players, 2027);
  sanitizeCareerOvrPotInPlace(created);
  syncSeasonRookieEligibilityInPlace(created);

  // ZIP 로스터 패치 및 프리게임 에디터 수정 사항은 새 게임 초기 데이터에만 적용 (기존 세이브 불변)
  const editorTouchedTeams = new Set<TeamId>();
  let namesBeforePatch: Map<string, string> | undefined;
  if (!skipPreGameEditor) {
    const installedPatch = getActiveRosterPatch();
    const activeRosterPatch = installedPatch && forExpansion ? withoutExpansionClub(installedPatch) : installedPatch;
    if (activeRosterPatch) {
      // 이름·사진만 바꾸는 패치는 전력 변화가 없으므로 현실 개막 라인업을 그대로 유지
      const rosterKey = (p: Player) =>
        [p.teamId, p.rosterTier, p.role, p.position, p.ability, p.militaryStatus].join('|');
      const before = new Map(
        Object.values(created.players).map((p) => [p.id, { name: p.name, teamId: p.teamId, key: rosterKey(p) }])
      );
      applyRosterPatchToCareerInPlace(created, activeRosterPatch);
      namesBeforePatch = new Map([...before].map(([id, b]) => [id, b.name]));
      for (const p of Object.values(created.players)) {
        const b = before.get(p.id);
        if (b?.key === rosterKey(p)) continue;
        editorTouchedTeams.add(p.teamId);
        if (b) editorTouchedTeams.add(b.teamId);
      }
    }
    const pgStore = preGameEditorStoreOverride ?? loadPreGameEditorStore();
    for (const ov of Object.values(pgStore.playerPatches ?? {})) {
      if (ov.teamId) editorTouchedTeams.add(ov.teamId);
    }
    for (const pid of Object.keys(pgStore.playerPatches ?? {})) {
      const orig = created.players[pid];
      if (orig) editorTouchedTeams.add(orig.teamId);
    }
    for (const cp of pgStore.createdPlayers ?? []) {
      if (cp.teamId) editorTouchedTeams.add(cp.teamId);
    }
    const appliedPreGameEdits = applyPreGameEditorStoreToNewCareerInPlace(created, pgStore);
    if (appliedPreGameEdits > 0) {
      created.transactionLogs.unshift({
        id: `tx-pregame-editor-${Date.now()}`,
        date: '2027-01-01',
        type: '엔트리',
        teamId,
        summary: `프리게임 에디터 사용자 정의 데이터 ${appliedPreGameEdits}건 초기 반영 완료`,
      });
    }
  }

  // 게임 시작 시점부터 KBO 10개 구단 전체 FA 자동 입찰 현황 즉시 활성화 + 10개 구단 현실적 1~9번 타순 & 9포지션 중복 0건 보장
  syncFaCompetitionMarketInPlace(created, '2027-01-01');
  for (const tid of TEAM_IDS) {
    const opt = optimizeBattingLineup(created, tid);
    if (opt.lineupOrder.length === 9) {
      const ts = created.teams[tid];
      const preservedStarterIdx = ts.nextStarterIdx;
      ts.lineupOrder = [...opt.lineupOrder];
      ts.lineupPositions = { ...opt.lineupPositions };
      ts.nextStarterIdx = preservedStarterIdx;
      const starterSet = new Set(opt.lineupOrder);
      ts.benchOrder = Object.values(created.players)
        .filter((p) => p.teamId === tid && p.role === '타자' && p.rosterTier === '1군' && !starterSet.has(p.id))
        .sort((a, b) => b.ability - a.ability)
        .map((p) => p.id);
    }
  }
  const untouchedTeams = TEAM_IDS.filter((tid) => !editorTouchedTeams.has(tid));
  if (untouchedTeams.length > 0) {
    applyRealisticOpeningLineupsInPlace(created, untouchedTeams, namesBeforePatch);
  }
  reconcileAllTeamsLineupPositionsInPlace(created);
  // 생성 마지막 단계에 합류한 선수(복무 대기·퓨처스 출신·패치 신규 선수)도 통산 소속팀을 채움
  for (const p of Object.values(created.players)) {
    if (!p.careerTeamHistory?.length) {
      const built = buildInitialPlayerTeamHistory(p, created.season);
      p.careerTeamHistory = built.history;
      p.isOneClubMan ??= built.isOneClubMan;
    }
    fillMissingPastClubsInPlace(p);
  }
  return created;
}
