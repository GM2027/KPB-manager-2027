import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { generate150DraftCandidates, getDraftCandidateDisplayRange } from '../../data/draftPool';
import { LiveBaseballGame } from '../liveGameEngine';
import { prepareLiveUserGame, simulateNextPostseasonGame } from '../simulator';
import { enterNextSeasonOffseason } from '../transactions';
import { getExperienceGrowthChance, getFirstTeamProspectDevBonus } from '../youngPlayerGrowth';
import { emptyPitcherStats } from '../stats';

// ============================================================================
// 1. 포스트시즌 상위 시드 대기 중: 비경기 팀 컨디션 변동 + 피로/연투/혹사 피로경고 해소
// ============================================================================
{
  const c = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 8201 });
  c.phase = 'POSTSEASON';
  c.gamesPlayed = 144;
  c.currentDate = `${c.season}-10-05`;
  // 1위 LG는 한국시리즈 직행 대기 중, 4위 두산 vs 5위 키움 와일드카드 진행
  c.postseason = {
    active: true,
    currentRound: 'WILDCARD',
    standingsSeed: ['LG', '삼성', 'KT', '두산', '키움'],
    seriesHistory: [],
    currentSeries: {
      round: 'WILDCARD',
      label: '와일드카드 결정전',
      higherSeedTeam: '두산',
      lowerSeedTeam: '키움',
      higherSeedRank: 4,
      lowerSeedRank: 5,
      winsRequiredHigher: 1,
      winsRequiredLower: 2,
      higherWins: 0,
      lowerWins: 0,
      games: [],
      winnerTeam: null,
    },
    champion: null,
    ksMvp: null,
    championEvent: null,
  };

  const lgPitcher = Object.values(c.players).find(
    (p) => p.teamId === 'LG' && p.role === '투수' && p.rosterTier === '1군'
  )!;
  lgPitcher.fatigue = 72;
  lgPitcher.consecutivePitchDays = 3;
  lgPitcher.recent3DayPitches = 62;
  lgPitcher.recentPitchLog = [
    { date: `${c.season}-09-25`, round: 140, pitches: 40, outs: 9, isStarter: false },
  ];
  lgPitcher.overuse = {
    consecutiveStarts: 0,
    consecutivePitchDays: 3,
    highPitchCountGames: 2,
    recent7dPitches: 120,
    riskLevel: '위험',
  };

  // LG 선수단 초기 컨디션 스냅샷
  const lgPlayersBefore = Object.values(c.players)
    .filter((p) => p.teamId === 'LG' && p.rosterTier === '1군')
    .map((p) => ({ id: p.id, form: p.form }));

  // 와일드카드 경기 시뮬레이션 (LG는 상위 시드 대기 중)
  let sim = c;
  for (let i = 0; i < 3; i += 1) {
    if (sim.phase !== 'POSTSEASON' || !sim.postseason.currentSeries) break;
    if (
      sim.postseason.currentSeries.higherSeedTeam === 'LG' ||
      sim.postseason.currentSeries.lowerSeedTeam === 'LG'
    ) {
      break;
    }
    sim = simulateNextPostseasonGame(sim).nextCareer;
  }

  const afterP = sim.players[lgPitcher.id];
  assert.ok(afterP.fatigue < 72, `대기 중 피로가 회복돼야 함 (got ${afterP.fatigue})`);
  assert.equal(afterP.consecutivePitchDays, 0, '대기 중 연투 일수는 0으로 해소돼야 함');
  assert.equal(afterP.overuse?.riskLevel, '정상', `대기 중 피로경고('위험')가 '정상'으로 해소돼야 함 (got ${afterP.overuse?.riskLevel})`);

  const changedFormCount = lgPlayersBefore.filter((b) => sim.players[b.id].form !== b.form).length;
  assert.ok(changedFormCount > 0, '포스트시즌 대기 중에도 선수단 컨디션 변동이 발생해야 함');
}

// ============================================================================
// 2. 문자 중계(LiveBaseballGame): 홈런·적시타·교체 배너가 다음 타석/투구 시작 시 즉시 해제
// ============================================================================
{
  const c = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 8202 });
  c.phase = 'REGULAR_SEASON';
  const prepared = prepareLiveUserGame(c)!;
  assert.ok(prepared, '실시간 중계 경기 준비 성공');
  const game = new LiveBaseballGame(prepared.input, c.playerTeamId, prepared.seed);

  // 배너가 뜰 때까지 진행한 뒤, 다음 타석/투구 시작 시 배너가 남지 않고 초기화되는지 검증
  let sawBanner = false;
  let verifiedCleared = false;
  for (let stepIdx = 0; stepIdx < 400 && !game.isFinal; stepIdx += 1) {
    const prevSeq = game.banner?.seq ?? null;
    const prevInning = game.inning;
    const prevHalf = game.half;
    game.advance();
    if (game.banner && game.banner.seq !== prevSeq && game.banner.kind !== 'final') {
      sawBanner = true;
      const capturedSeq = game.banner.seq;
      if (!game.isFinal && game.phase !== 'HALF_END') {
        game.advance();
        // 같은 이닝 안에서 다음 타석/투구로 넘어갔을 때 이전 배너가 그대로 남아 있으면 안 됨
        if (game.inning === prevInning && game.half === prevHalf) {
          assert.notEqual(
            game.banner?.seq ?? null,
            capturedSeq,
            '같은 이닝 내 다음 타석/투구 진행 시 이전 홈런/적시타/교체 팝업 배너가 잔류하면 안 됨'
          );
          verifiedCleared = true;
          break;
        }
      }
    }
  }
  assert.ok(sawBanner && verifiedCleared, '문자 중계 배너 생성 및 같은 이닝 내 즉시 해제 검증 완료');
}

// ============================================================================
// 3. 1군 저출장 유망주 성장 개선: 어빌 비례 육성 보너스 + 낮은 workload 경험 성장
// ============================================================================
{
  const c = createNewCareer({ teamId: 'LG', gmName: '단장', seed: 8203 });
  const prospect = Object.values(c.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.age <= 24
  )!;
  prospect.age = 21;
  prospect.ability = 60;
  prospect.potential = 82;
  prospect.rosterTier = '1군';
  prospect.trainingFocus = '타격';

  const devBonusLow = getFirstTeamProspectDevBonus(60, true);
  const devBonusMid = getFirstTeamProspectDevBonus(68, true);
  const devBonusHigh = getFirstTeamProspectDevBonus(76, true);
  assert.ok(devBonusLow > devBonusMid && devBonusMid > devBonusHigh && devBonusHigh === 0);

  // 간헐적 출장(workload = 0.10) 유망주도 1군 경험 성장 확률이 0보다 커야 함 (기존 0.25 미만은 0%)
  const expChance = getExperienceGrowthChance({
    player: prospect,
    headroom: 22,
    workload: 0.10,
    trainingMatched: true,
    coachBonus: 0.2,
  });
  assert.ok(expChance >= 0.15, `간헐적 출장 1군 유망주 경험 성장 확률 확보 필요 (got ${expChance})`);
}

// ============================================================================
// 4. 드래프트 예상 범위(상위 10순위권 vs 11~30 vs 31+ 하위 로또) & 하위 라운드 로또 유망주 존재
// ============================================================================
{
  const cands = generate150DraftCandidates(8204, false, 2028, 150);
  const top5 = cands.find((x) => x.id === 5)!;
  const mid20 = cands.find((x) => x.id === 20)!;
  const late80 = cands.find((x) => x.id === 80)!;

  assert.equal(top5.scoutAccuracy, '보통');
  assert.equal(mid20.scoutAccuracy, '미확인');
  assert.equal(late80.scoutAccuracy, '미확인');

  const rTop = getDraftCandidateDisplayRange('test-career', top5);
  const rMid = getDraftCandidateDisplayRange('test-career', mid20);
  const rLate = getDraftCandidateDisplayRange('test-career', late80);
  assert.ok(
    rTop.potHalfWidth < rMid.potHalfWidth && rMid.potHalfWidth < rLate.potHalfWidth,
    `상위10(${rTop.potHalfWidth}) < 중위(${rMid.potHalfWidth}) < 하위라운드(${rLate.potHalfWidth}) 순으로 범위 확대`
  );

  // 정밀 스카우트 후에도 정확한 단일 수치가 아니라 좁혀진 예상 범위로 표시 (합류 후 확정)
  const rLateScouted = getDraftCandidateDisplayRange('test-career', { ...late80, scoutAccuracy: '정밀' });
  assert.ok(rLateScouted.potHalfWidth > 0 && rLateScouted.potHalfWidth < rLate.potHalfWidth);
  assert.ok(rLateScouted.ovrMin <= late80.ability && late80.ability <= rLateScouted.ovrMax);
  assert.ok(rLateScouted.potMin <= late80.potential && late80.potential <= rLateScouted.potMax);

  // 하위 라운드(id 36~148)에 숨겨진 고잠재력(POT 81+) 로또 유망주가 실제로 존재하는지 확인
  const sleepers = cands.filter((x) => x.id >= 36 && x.potential >= 81);
  assert.ok(sleepers.length >= 3, `하위 라운드 로또 유망주(POT 81+)가 3명 이상 있어야 함 (got ${sleepers.length})`);
}

// ============================================================================
// 5. 노장 레전드 은퇴 시 은퇴식 이벤트 생성 (만 44세 확정 은퇴 + FA 은퇴 누락 방지)
// ============================================================================
{
  const c = createNewCareer({ teamId: 'SSG', gmName: '단장', seed: 8205 });
  c.phase = 'OFFSEASON';
  c.offseasonRolledOverSeason = undefined;
  const legend = Object.values(c.players).find(
    (p) => p.teamId === 'SSG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  legend.age = 43; // 연도 전환 시 44세 도달 → 확정 은퇴 + 은퇴식 생성
  legend.birthDate = `${c.season - 43}-02-10`;
  legend.serviceYears = 18;
  legend.clubTenureSeasons = 18;
  legend.ability = 75;
  legend.contract.pendingExtension = undefined;
  legend.stats = legend.role === '투수' ? emptyPitcherStats(false) : legend.stats;

  const rolled = enterNextSeasonOffseason(c).nextCareer;
  assert.equal(rolled.players[legend.id].rosterTier, '은퇴', '만 44세 도달 레전드는 은퇴 처리돼야 함');
  const ceremony = (rolled.retirementCeremonies ?? []).find((rc) => rc.playerId === legend.id);
  assert.ok(ceremony, '우리 구단 레전드 은퇴 시 은퇴식 이벤트가 자동 생성돼야 함');
}

console.log('userFeedbackFiveItems20261222: ALL 5 ITEMS PASSED');
