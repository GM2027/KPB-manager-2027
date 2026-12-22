import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { applyManagerPreGameRecommendation } from '../franchiseSystems';
import { buildRealisticPitchingPlan } from '../pitchingUsageEngine';
import { simulateNextRegularGame } from '../simulator';
import {
  reorderStartingRotation,
  setNextStartingPitcher,
  swapRotationWithBullpen,
} from '../transactions';

function run() {
  // 1. 개막 전(gamesPlayed === 0) 선발 로테이션 순번 조정 시 1선발부터 순서대로 실제 등판하는지 검증
  let career = createNewCareer({ teamId: 'LG', gmName: '선발로테검증', seed: 202788, skipPreGameEditor: true });
  career.phase = 'REGULAR_SEASON';
  const origRot = [...career.teams.LG.rotationOrder];
  assert.ok(origRot.length >= 5);

  // 5선발을 1선발로, 4선발을 2선발로 이동 (감독 추천과 완전히 다른 단장 커스텀 로테이션)
  career = reorderStartingRotation(career, 4, 0);
  career = reorderStartingRotation(career, 4, 1);
  const customRot = [...career.teams.LG.rotationOrder];
  assert.equal(customRot[0], origRot[4], '5선발이 1선발로 이동되어야 합니다');
  assert.equal(customRot[1], origRot[3], '4선발이 2선발로 이동되어야 합니다');
  assert.equal(career.teams.LG.nextStarterIdx, 0, '개막 전 로테이션 조정 시 다음 등판 차례는 1선발(0)이어야 합니다');
  assert.equal(career.teams.LG.rotationLockedByUser, true, '수동 로테이션 조정 시 단장 편성 고정이 자동 활성화되어야 합니다');

  // 2. '감독 추천 일괄 적용(both)' 실행 시 단장 편성 고정된 선발 로테이션은 덮어쓰지 않아야 함
  const afterBoth = applyManagerPreGameRecommendation(career, 'both');
  assert.deepEqual(
    afterBoth.teams.LG.rotationOrder,
    customRot,
    '단장 편성 고정 상태에서 감독 추천 일괄 적용(both)을 눌러도 선발 로테이션이 덮어써지면 안 됩니다'
  );
  assert.equal(afterBoth.teams.LG.rotationLockedByUser, true);

  // 3. 실제 5경기 시뮬레이션 시 단장이 조정한 커스텀 로테이션 순서(1→2→3→4→5)대로 등판하는지 검증
  let simCareer = afterBoth;
  const startedIds: string[] = [];
  for (let g = 0; g < 5; g++) {
    const res = simulateNextRegularGame(simCareer);
    simCareer = res.nextCareer;
    const myGame = simCareer.lastSeriesReport?.playerTeamGames?.[0];
    assert.ok(myGame, `${g + 1}차전 경기 기록이 존재해야 합니다`);
    const myStarterId =
      myGame.homeTeam === 'LG'
        ? myGame.boxscore?.homePitchers?.[0]?.playerId
        : myGame.boxscore?.awayPitchers?.[0]?.playerId;
    assert.ok(myStarterId);
    startedIds.push(myStarterId);
  }
  assert.deepEqual(
    startedIds,
    customRot.slice(0, 5),
    '실제 5경기 선발 등판 순서가 단장이 조정한 커스텀 1~5선발 순서와 100% 일치해야 합니다'
  );

  // 4. 시즌 중 특정 선발을 '다음 등판'으로 직접 지정(setNextStartingPitcher) 시 해당 투수가 즉시 다음 경기에 등판
  //    (충분한 휴식 보장을 위해 4일 이상 휴식한 슬롯 선택)
  const midCareer = structuredClone(simCareer);
  // customRot[1]은 2차전에 등판했으므로 6차전 기준 4일 휴식 완료 상태
  const designated = setNextStartingPitcher(midCareer, 1);
  assert.equal(designated.teams.LG.nextStarterIdx, 1);
  const nextGameRes = simulateNextRegularGame(designated);
  const g6 = nextGameRes.nextCareer.lastSeriesReport?.playerTeamGames?.[0];
  assert.ok(g6);
  const g6StarterId =
    g6.homeTeam === 'LG'
      ? g6.boxscore?.homePitchers?.[0]?.playerId
      : g6.boxscore?.awayPitchers?.[0]?.playerId;
  assert.equal(g6StarterId, customRot[1], '다음 등판으로 직접 지정한 투수가 즉시 선발 등판해야 합니다');
  assert.equal(
    nextGameRes.nextCareer.teams.LG.nextStarterIdx,
    2,
    '지정 선발 등판 후 다음 차례가 바로 다음 순번(2)으로 이동해야 합니다'
  );

  // 5. 앞선 선발(index 0)이 부상 중일 때도 nextStarterIdx=3(4선발)이 밀리지 않고 정확히 4선발이 등판하는지 검증
  const injCareer = createNewCareer({ teamId: 'LG', gmName: '부상인덱스검증', seed: 202789, skipPreGameEditor: true });
  injCareer.phase = 'REGULAR_SEASON';
  const rot5 = injCareer.teams.LG.rotationOrder.slice(0, 5);
  injCareer.players[rot5[0]].injury = {
    id: 'inj-sp0',
    playerId: rot5[0],
    playerName: injCareer.players[rot5[0]].name,
    teamId: 'LG',
    description: '팔꿈치 염증',
    severity: '보통',
    daysTotal: 14,
    daysRemaining: 14,
    occurredRound: 1,
    occurredDate: '2027-03-28',
  };
  injCareer.teams.LG.nextStarterIdx = 3; // rot5[3] (4선발)
  const planInj = buildRealisticPitchingPlan(injCareer, 'LG', 1, '2027-03-28', {
    isPostseason: false,
    isOnNationalDuty: () => false,
  });
  assert.equal(
    planInj.starter.id,
    rot5[3],
    '1선발 부상 시에도 nextStarterIdx=3은 밀리지 않고 정확히 4선발(rot5[3])을 등판시켜야 합니다'
  );
  assert.equal(
    injCareer.teams.LG.nextStarterIdx,
    4,
    '4선발 등판 후 전체 rotationOrder 기준 다음 차례는 5선발(4)이어야 합니다'
  );

  // 6. 불펜에서 선발로 전환(swapRotationWithBullpen)한 투수가 2일 전 가벼운 구원 등판 후에도 정상 선발 투입되는지 검증
  const bpCareer = createNewCareer({ teamId: 'LG', gmName: '불펜전환검증', seed: 202790, skipPreGameEditor: true });
  bpCareer.phase = 'REGULAR_SEASON';
  const bpId = bpCareer.teams.LG.bullpenOrder.find(
    (id) => bpCareer.players[id]?.rosterTier === '1군' && !bpCareer.players[id]?.injury
  )!;
  const bpSwapped = swapRotationWithBullpen(bpCareer, 0, bpId);
  const promotedSp = bpSwapped.players[bpId];
  promotedSp.lastPitchedDate = '2027-03-26';
  promotedSp.lastPitchedRound = 1;
  promotedSp.fatigue = 22;
  promotedSp.recentPitchLog = [{ round: 1, date: '2027-03-26', pitches: 14, outs: 3, isStarter: false }];
  const planBp = buildRealisticPitchingPlan(bpSwapped, 'LG', 3, '2027-03-28', {
    isPostseason: false,
    isOnNationalDuty: () => false,
  });
  assert.equal(
    planBp.starter.id,
    bpId,
    '불펜에서 선발로 교체 투입한 투수(구원 2일 휴식·피로 22%)가 건너뛰어지지 않고 정상 선발 등판해야 합니다'
  );

  console.log('userRotationOrder.test.ts PASSED (opening custom 1-5 order, lock vs batch rec, setNextStartingPitcher, injury cursor sync, bullpen-to-starter eligibility)');
}

run();
