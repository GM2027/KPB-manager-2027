import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  getScheduledAndRestingRotationStarters,
  normalizeGameDayActiveInPlace,
} from '../expansionRules';
import { buildRealisticPitchingPlan } from '../pitchingUsageEngine';
import { applyManagerPreGameRecommendation } from '../franchiseSystems';
import { simulateNextRegularGame } from '../simulator';
import { autoRebalanceUserClubRoster, callUpPlayer, updateRosterPlacement } from '../transactions';

function run() {
  // 1. 30명 등록(선발 5 + 불펜 10 + 야수 15) 시 비등판 휴식 선발 2명이 미출장 지정되어 불펜 10명 전원 출장 가능
  let career = createNewCareer({ teamId: 'LG', gmName: '휴식선발미출장', seed: 202705 });
  const farmRelievers = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === 'LG' &&
        p.rosterTier === '2군' &&
        p.role === '투수' &&
        p.position !== 'SP' &&
        !p.injury &&
        p.category === '국내' &&
        p.militaryStatus !== '복무 중'
    )
    .sort((a, b) => b.ability - a.ability)
    .slice(0, 2);
  assert.equal(farmRelievers.length, 2, '2군 불펜 2명 확보');

  for (const rp of farmRelievers) {
    career = callUpPlayer(career, rp.id);
  }

  const firstLg = () => Object.values(career.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군');
  assert.equal(firstLg().length, 30, '1군 등록 30명');
  assert.equal(firstLg().filter((p) => p.gameDayActive).length, 28, '당일 출장 28명');

  const lgTeam = career.teams.LG;
  const activeBullpenAfterCallup = lgTeam.bullpenOrder.filter((id) => career.players[id]?.gameDayActive);
  assert.equal(
    activeBullpenAfterCallup.length,
    lgTeam.bullpenOrder.length,
    `콜업 직후 불펜 전원(${lgTeam.bullpenOrder.length}명) 출장 가능해야 함`
  );
  const inactiveRotAfterCallup = lgTeam.rotationOrder.filter((id) => !career.players[id]?.gameDayActive);
  assert.equal(inactiveRotAfterCallup.length, 2, '미출장 2명은 비등판 휴식 선발 2명이어야 함');
  const scheduled0 = lgTeam.rotationOrder[lgTeam.nextStarterIdx % lgTeam.rotationOrder.length];
  assert.equal(career.players[scheduled0].gameDayActive, true, '당일 예정 선발은 출장 유지');

  // 2. 기존 세이브처럼 선발 5인이 모두 출장이고 불펜 2명이 제외돼 있는 상태 → 출장 버튼 / 자동 정비 / 경기 진행 시 즉시 교정
  const legacy = structuredClone(career);
  for (const sid of legacy.teams.LG.rotationOrder) {
    legacy.players[sid].gameDayActive = true;
  }
  const forcedOutBp = legacy.teams.LG.bullpenOrder.slice(-2);
  for (const bid of forcedOutBp) {
    legacy.players[bid].gameDayActive = false;
  }

  // (a) 단장이 제외된 불펜 투수에게 직접 '출장' 클릭 시 다른 불펜이 아닌 휴식 선발과 교체
  const manualToggle = updateRosterPlacement(legacy, forcedOutBp[0], { gameDayActive: true });
  assert.equal(manualToggle.players[forcedOutBp[0]].gameDayActive, true);
  assert.equal(
    manualToggle.teams.LG.rotationOrder.filter((id) => !manualToggle.players[id].gameDayActive).length,
    1,
    '불펜 출장 전환 시 휴식 선발이 미출장으로 교체되어야 함'
  );
  const activeBpAfterManual = manualToggle.teams.LG.bullpenOrder.filter(
    (id) => manualToggle.players[id].gameDayActive
  ).length;
  assert.equal(
    activeBpAfterManual,
    manualToggle.teams.LG.bullpenOrder.length - 1,
    '다른 불펜 투수가 밀려나지 않아야 함'
  );

  // (b) 자동 정비 실행 시 선발 5인 고정 대신 휴식 선발 2명 미출장 + 불펜 전원 출장
  const rebalanced = autoRebalanceUserClubRoster(legacy).nextCareer;
  assert.equal(
    rebalanced.teams.LG.bullpenOrder.filter((id) => !rebalanced.players[id].injury && rebalanced.players[id].gameDayActive).length,
    rebalanced.teams.LG.bullpenOrder.filter((id) => !rebalanced.players[id].injury).length,
    '자동 정비 후 건강한 불펜 전원 출장'
  );
  assert.equal(
    rebalanced.teams.LG.rotationOrder.filter((id) => !rebalanced.players[id].gameDayActive).length,
    2,
    '자동 정비 후 휴식 선발 2명 미출장'
  );

  // (c) 정규시즌 8경기 연속 진행 중 매 경기 출장 28명 이하 + 건강한 불펜 전원 가용 + 실제 등판 선발 출장 보장
  let sim = structuredClone(legacy);
  sim.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 8; i++) {
    // 경기 직전 플랜에서도 불펜 전원(부상 제외) 가용 확인
    const preview = structuredClone(sim);
    const plan = buildRealisticPitchingPlan(preview, 'LG', preview.gamesPlayed + 1, preview.currentDate ?? '2027-04-01', {
      isPostseason: false,
      isOnNationalDuty: () => false,
    });
    assert.equal(preview.players[plan.starter.id].gameDayActive, true, `R${i + 1} 당일 선발 출장 보장`);
    const healthyBpCount = preview.teams.LG.bullpenOrder.filter(
      (id) => preview.players[id]?.rosterTier === '1군' && !preview.players[id]?.injury
    ).length;
    assert.equal(
      plan.relievers.length,
      healthyBpCount,
      `R${i + 1} 건강한 불펜 전원(${healthyBpCount}명)이 당일 불펜에 포함되어야 함 (실제 ${plan.relievers.length}명)`
    );

    sim = simulateNextRegularGame(sim).nextCareer;
    const firstNow = Object.values(sim.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군');
    assert.ok(firstNow.filter((p) => p.gameDayActive).length <= 28, `R${i + 1} 출장 28명 상한 유지`);
  }

  // 3. 단장이 직접 제외한 불펜 투수(gameDayExcludedByUser)는 자동으로 출장시키지 않음
  const manualExcludedBpId = career.teams.LG.bullpenOrder[career.teams.LG.bullpenOrder.length - 1];
  let manualExCareer = updateRosterPlacement(career, manualExcludedBpId, { gameDayActive: false });
  assert.equal(manualExCareer.players[manualExcludedBpId].gameDayExcludedByUser, true);
  normalizeGameDayActiveInPlace(manualExCareer, 'LG', { fill: true });
  assert.equal(
    manualExCareer.players[manualExcludedBpId].gameDayActive,
    false,
    '단장이 직접 제외한 불펜 투수는 자동 채움되지 않아야 함'
  );

  // 4. 투타겸업(AUTO_DUAL) 선발이 선발 타순(lineupOrder)에 포함된 경우 미출장 후보에서 보호
  const twoWayCareer = structuredClone(career);
  const rotSp2 = twoWayCareer.players[twoWayCareer.teams.LG.rotationOrder[4]];
  twoWayCareer.teams.LG.lineupOrder[8] = rotSp2.id;
  const { restingStarters } = getScheduledAndRestingRotationStarters(twoWayCareer, 'LG');
  assert.equal(
    restingStarters.some((p) => p.id === rotSp2.id),
    false,
    '선발 타순에 포함된 투타겸업 선발은 휴식 미출장 후보에서 제외되어야 함'
  );

  // 5. 휴식 선발이 모두 이미 제외된 상태에서도 당일 예정 선발이 제외돼 있으면 비주전과 교대해 반드시 복귀
  const shortRot = structuredClone(career);
  const sps = shortRot.teams.LG.rotationOrder.map((id) => shortRot.players[id]);
  for (const sp of sps) sp.gameDayActive = false;
  const nonSpFirst = Object.values(shortRot.players).filter(
    (p) => p.teamId === 'LG' && p.rosterTier === '1군' && !shortRot.teams.LG.rotationOrder.includes(p.id)
  );
  for (const p of nonSpFirst) p.gameDayActive = true;
  // 비선발 25명 + 다른 선수로 28명 꽉 채움 (임시로 3명 추가)
  const extra2nd = Object.values(shortRot.players)
    .filter((p) => p.teamId === 'LG' && p.rosterTier === '2군' && !p.injury)
    .slice(0, 3);
  for (const e of extra2nd) {
    e.rosterTier = '1군';
    e.gameDayActive = true;
  }
  const schedSpId = shortRot.teams.LG.rotationOrder[shortRot.teams.LG.nextStarterIdx % shortRot.teams.LG.rotationOrder.length];
  normalizeGameDayActiveInPlace(shortRot, 'LG', { fill: true });
  assert.equal(
    shortRot.players[schedSpId].gameDayActive,
    true,
    '휴식 선발이 모두 제외돼 있어도 당일 예정 선발은 반드시 출장 명단에 복귀해야 함'
  );
  assert.ok(
    Object.values(shortRot.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.gameDayActive).length <= 28,
    '당일 예정 선발 복귀 후에도 28명 상한 유지'
  );

  // 6. 감독 추천 적용·1군 등록·경기 사이 정리에서도 불펜 대신 휴식 선발이 미출장
  const restOut = (c: typeof career, tag: string) => {
    const t = c.teams.LG;
    const { scheduledStarterId } = getScheduledAndRestingRotationStarters(c, 'LG');
    const penOut = t.bullpenOrder.filter((id) => !c.players[id].injury && !c.players[id].gameDayActive);
    assert.equal(penOut.length, 0, `${tag}: 불펜이 제외되면 안 됨`);
    assert.equal(t.rotationOrder.filter((id) => !c.players[id].gameDayActive).length, 2, `${tag}: 휴식 선발 2명 미출장`);
    assert.equal(c.players[scheduledStarterId!].gameDayActive, true, `${tag}: 당일 선발 출장`);
  };
  const season = structuredClone(legacy);
  season.phase = 'REGULAR_SEASON';
  for (const mode of ['lineup', 'rotation', 'both'] as const) {
    restOut(applyManagerPreGameRecommendation(season, mode), `추천 적용 ${mode}`);
  }
  const between = structuredClone(season);
  normalizeGameDayActiveInPlace(between, 'LG');
  restOut(between, '경기 사이 정리');

  let promoted = createNewCareer({ teamId: 'LG', gmName: '직접등록', seed: 202705 });
  for (const rp of farmRelievers) promoted = updateRosterPlacement(promoted, rp.id, { rosterTier: '1군' });
  restOut(promoted, '직접 1군 등록');

  // 단장이 직접 제외한 불펜과 포스트시즌 제출 명단은 그대로
  const kept = structuredClone(manualExCareer);
  normalizeGameDayActiveInPlace(kept, 'LG');
  assert.equal(kept.players[manualExcludedBpId].gameDayActive, false);
  const post = structuredClone(legacy);
  post.phase = 'POSTSEASON';
  normalizeGameDayActiveInPlace(post, 'LG');
  for (const id of forcedOutBp) assert.equal(post.players[id].gameDayActive, false);

  console.log('gameDayRotationInactive tests passed');
}

run();
