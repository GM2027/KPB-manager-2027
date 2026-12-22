import assert from 'node:assert/strict';
import { KBO_TEAMS } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import { resolveHistoricalTeamLabel } from '../../components/PlayerSeasonStatsTable';
import { setActiveCustomTeamNames } from '../../utils/customTeamNameRegistry';
import {
  archiveCareerSeasonStatsToHistoricalInPlace,
  recordCompletedSeasonToHistoricalSeasonsInPlace,
  resolvePlayerTeamIdForSeason,
} from '../../data/playerMetadata';
import {
  appendPlayerTeamHistoryInPlace,
  completeAndAdvanceOffseason8Step,
} from '../leagueLifeEngine';
import { syncFaCompetitionMarketInPlace } from '../faCompetitionEngine';
import { enterNextSeasonOffseason } from '../transactions';
import { emptyBatterStats } from '../stats';

// ============================================================================
// TEST 1: 시상식 종료 후(연도 전환 전) FA 영입 / 트레이드 시 직전 시즌 성적 소속팀 보존
// 예) 2028시즌 NC 소속 선수를 연도 전환 전 SSG가 FA 영입해도 2028 성적은 'NC'로 기록돼야 함
// ============================================================================
{
  const c = createNewCareer({ teamId: 'SSG', gmName: '단장', seed: 7801 });
  const finishedSeason = c.season; // 2027 (또는 2028)
  c.phase = 'OFFSEASON';
  c.offseasonRolledOverSeason = undefined;
  c.currentDate = `${finishedSeason}-11-25`;

  const ncBatter = Object.values(c.players).find(
    (p) => p.teamId === 'NC' && p.role === '타자' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  assert.ok(ncBatter, 'NC 1군 국내 타자 존재 확인');

  ncBatter.stats = {
    ...emptyBatterStats(false),
    G: 132,
    PA: 540,
    AB: 475,
    H: 145,
    B2: 26,
    B3: 2,
    HR: 16,
    BB: 54,
    HBP: 6,
    SF: 5,
    SO: 72,
    R: 74,
    RBI: 78,
    SB: 8,
    TB: 223,
  };
  ncBatter.careerTeamHistory = [
    {
      teamLabel: 'NC 다이노스',
      teamId: 'NC',
      league: 'KBO',
      fromSeason: finishedSeason - 4,
    },
  ];

  // (A) KS 직후 아카이빙이 안 된 상태에서 연도 전환 전 FA 이적 발생 시에도 careerTeamHistory 기반 'NC' 보존
  const noPreArchivePlayer = structuredClone(ncBatter);
  noPreArchivePlayer.teamId = 'SSG';
  noPreArchivePlayer.formerTeamId = undefined;
  noPreArchivePlayer.rosterTier = '1군';
  noPreArchivePlayer.signedAsFaSeason = finishedSeason + 1;
  appendPlayerTeamHistoryInPlace(
    noPreArchivePlayer,
    'SSG',
    finishedSeason + 1,
    `${finishedSeason + 1} FA 이적 (B등급)`,
    { transferDate: `${finishedSeason}-11-26`, moveType: 'FA 이적', fromTeamId: 'NC' }
  );
  assert.equal(
    resolvePlayerTeamIdForSeason(noPreArchivePlayer, finishedSeason),
    'NC',
    '연도 전환 전 FA 이적 시 해당 시즌 소속팀 판별은 이적 전 팀(NC)이어야 함'
  );
  const ncShort = KBO_TEAMS['NC'].shortName;
  const ssgShort = KBO_TEAMS['SSG'].shortName;
  recordCompletedSeasonToHistoricalSeasonsInPlace(noPreArchivePlayer, finishedSeason);
  const rowNoPre = (noPreArchivePlayer.historicalSeasons ?? []).find((r) => r.season === finishedSeason);
  assert.equal(
    rowNoPre?.team,
    ncShort,
    `연도 전환 전 FA 이적 선수도 ${finishedSeason}시즌 공식 성적 팀은 NC(${ncShort})여야 함 (got ${rowNoPre?.team})`
  );
  assert.notEqual(rowNoPre?.team, ssgShort);

  // (B) KS 직후 아카이빙 후 -> 연도 전환 전 SSG FA 이적 -> enterNextSeasonOffseason 실행 시에도 'NC' 유지
  archiveCareerSeasonStatsToHistoricalInPlace(c, finishedSeason);
  ncBatter.teamId = 'SSG';
  ncBatter.formerTeamId = undefined;
  ncBatter.rosterTier = '1군';
  ncBatter.signedAsFaSeason = finishedSeason + 1;
  appendPlayerTeamHistoryInPlace(
    ncBatter,
    'SSG',
    finishedSeason + 1,
    `${finishedSeason + 1} FA 이적 (B등급)`,
    { transferDate: `${finishedSeason}-11-26`, moveType: 'FA 이적', fromTeamId: 'NC' }
  );

  // (C) 연도 전환 전 트레이드(NC -> SSG)도 동일하게 직전 시즌 소속팀 'NC' 보존
  const ncTradeTarget = Object.values(c.players).find(
    (p) => p.teamId === 'NC' && p.id !== ncBatter.id && p.role === '타자' && p.rosterTier === '1군'
  )!;
  ncTradeTarget.stats = {
    ...emptyBatterStats(false),
    G: 110,
    PA: 420,
    AB: 370,
    H: 105,
    HR: 11,
    RBI: 52,
    BB: 42,
    TB: 162,
  };
  ncTradeTarget.careerTeamHistory = [
    {
      teamLabel: 'NC 다이노스',
      teamId: 'NC',
      league: 'KBO',
      fromSeason: finishedSeason - 2,
    },
  ];
  ncTradeTarget.teamId = 'SSG';
  ncTradeTarget.clubTenureSeasons = 1;
  ncTradeTarget.acquiredSeason = finishedSeason + 1;
  appendPlayerTeamHistoryInPlace(
    ncTradeTarget,
    'SSG',
    finishedSeason + 1,
    'NC→SSG 트레이드',
    { transferDate: `${finishedSeason}-11-27`, moveType: '트레이드', fromTeamId: 'NC' }
  );

  // 연도 전환(다음 시즌 오프시즌 진입) 실행
  const rolled = enterNextSeasonOffseason(c).nextCareer;
  const rolledFaRow = (rolled.players[ncBatter.id].historicalSeasons ?? []).find(
    (r) => r.season === finishedSeason
  );
  const rolledTradeRow = (rolled.players[ncTradeTarget.id].historicalSeasons ?? []).find(
    (r) => r.season === finishedSeason
  );
  assert.equal(
    rolledFaRow?.team,
    ncShort,
    `연도 전환 후에도 FA 영입 선수의 ${finishedSeason}시즌 기록 소속팀은 NC(${ncShort})여야 함 (got ${rolledFaRow?.team})`
  );
  assert.equal(
    rolledTradeRow?.team,
    ncShort,
    `연도 전환 후에도 연도 전환 전 트레이드 선수의 ${finishedSeason}시즌 기록 소속팀은 NC(${ncShort})여야 함 (got ${rolledTradeRow?.team})`
  );
  assert.equal(rolled.players[ncBatter.id].teamId, 'SSG', '새 시즌 현재 소속팀은 정상적으로 SSG 유지');
  assert.equal(
    rolled.players[ncTradeTarget.id].clubTenureSeasons,
    1,
    '연도 전환 전 트레이드 합류 선수는 새 구단 1년차로 시작해야 함 (중복 +1 금지)'
  );

  // (D) 가상 구단명('랩터스')으로 저장된 과거 시즌 기록도 로스터 패치/사용자 구단명 적용 시 현재 구단 약칭으로 자동 표시
  try {
    setActiveCustomTeamNames({ NC: { name: 'NC 다이노스', shortName: 'NC' } });
    assert.equal(
      resolveHistoricalTeamLabel('랩터스', finishedSeason, rolled.players[ncBatter.id]),
      'NC',
      '기본 가상 구단명(랩터스)으로 저장된 과거 기록도 로스터 패치 구단명(NC)으로 표시돼야 함'
    );
    assert.equal(
      resolveHistoricalTeamLabel('창원 랩터스', finishedSeason, rolled.players[ncBatter.id]),
      'NC',
      '기본 가상 구단 풀네임(창원 랩터스)도 로스터 패치 구단명(NC)으로 표시돼야 함'
    );
  } finally {
    setActiveCustomTeamNames(null);
  }
}

// ============================================================================
// TEST 2: 오프시즌 단장실 1→6단계(전력 보강)까지 단계별로 진행해도 외부 대어 FA가
//         AI에 선점되지 않고 그대로 유지되며, 7단계(개막 준비) 진입 시 자동 라운드 시작
// ============================================================================
{
  const c = createNewCareer({ teamId: 'SSG', gmName: '단장', seed: 7802 });
  c.phase = 'OFFSEASON';
  c.offseasonRolledOverSeason = c.season;
  c.pendingAwardsCeremonySeason = undefined;
  c.offseasonStep8 = 'SETTLEMENT';
  c.completedOffseasonSteps8 = [];
  c.currentDate = `${c.season}-01-05`;

  // 타 구단 특급 외부 FA 2명 생성
  const externalStars = Object.values(c.players)
    .filter((p) => p.teamId !== 'SSG' && p.category === '국내' && p.ability >= 78 && p.age <= 34)
    .slice(0, 2);
  assert.ok(externalStars.length >= 2, '외부 대어 FA 후보 2명 이상 필요');
  for (const star of externalStars) {
    star.formerTeamId = star.teamId;
    star.rosterTier = 'FA';
    star.contract.status = '만료';
    star.contract.yearsRemaining = 0;
    star.contract.isFAEligible = true;
    star.serviceYears = Math.max(star.serviceYears, 9);
    star.registrationDays = Math.max(star.registrationDays ?? 0, 145 * 9);
  }

  syncFaCompetitionMarketInPlace(c, `${c.season}-01-05`);
  const initialRound = c.faCompetition?.round ?? 1;
  assert.equal(initialRound, 1);

  let cur = c;
  for (const step of ['OWNER_EVAL', 'COACH_STAFF', 'ROSTER_CLEANUP', 'PLAYER_CONTRACTS', 'ROSTER_UPGRADE'] as const) {
    cur = completeAndAdvanceOffseason8Step(cur, step).nextCareer;
  }
  const faComp = cur.faCompetition;
  assert.equal(
    faComp?.round,
    initialRound,
    '6단계(전력 보강) 진입 직후까지 FA 자동 라운드가 돌면 안 됨'
  );
  for (const star of externalStars) {
    const status: string | undefined = faComp?.negotiations[star.id]?.status;
    assert.equal(
      status,
      '입찰중',
      `6단계(전력 보강) 도착 시 외부 대어 FA ${star.name}는 아직 입찰중 상태여야 함 (got ${status})`
    );
  }

  // 7단계(개막 준비)로 넘어가면 그제서야 잔여 FA 시장 자동 라운드 1회 진행
  const step7 = completeAndAdvanceOffseason8Step(cur, 'OPENING_PREP').nextCareer;
  assert.equal(
    step7.faCompetition?.round,
    initialRound + 1,
    '6단계 완료 후 7단계(개막 준비) 진입 시 잔여 FA 시장 1라운드 자동 진행'
  );
}

console.log('offseasonFaAttributionAndTiming: passed');
