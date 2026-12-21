import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  applyBulkTeamActionInCareer,
  applyClubStatusEditInCareer,
  applyDraftCandidateEditInCareer,
  applyDraftOrderEditInCareer,
  applyDraftRevealAllInCareer,
  applyPlayerEditToCareer,
  applyPlayerSeasonStatsEditInCareer,
  applyRetiredNumberEditorActionInCareer,
  applyStadiumSpecEditInCareer,
  playerToEditorDraft,
  undoLastEditorChangeInCareer,
} from '../editorEngine';
import { getScoutedRatingDisplay } from '../scoutingFogEngine';
import { evaluateTradeProposal } from '../transactions';
import type { BatterStats } from '../../types/kbo';

function run() {
  let career = createNewCareer({ teamId: 'LG', seed: 2027, skipPreGameEditor: true });

  // 1. Sandbox rules: editorForceTrades & editorRevealAllRatings
  const lgPlayers = Object.values(career.players).filter((p) => p.teamId === 'LG' && p.rosterTier === '2군');
  const ssPlayers = Object.values(career.players).filter((p) => p.teamId === '삼성' && p.rosterTier === '1군');
  assert(lgPlayers.length > 0 && ssPlayers.length > 0, 'Need players for trade test');
  const lowValueLg = [...lgPlayers].sort((a, b) => a.ability - b.ability)[0];
  const starSs = [...ssPlayers].sort((a, b) => b.ability - a.ability)[0];

  career.editorForceTrades = true;
  const forcedEval = evaluateTradeProposal(career, '삼성', [lowValueLg.id], [starSs.id]);
  assert.equal(forcedEval.decision, '수락', 'editorForceTrades must force trade acceptance');

  career.editorRevealAllRatings = true;
  const revealed = getScoutedRatingDisplay(career, starSs, true);
  assert.equal(revealed.isFogged, false, 'editorRevealAllRatings must disable fog');
  assert.equal(revealed.ovrText, String(Math.round(starSs.ability)), 'exact ability must be displayed');

  // 2. Extended player draft fields + Undo
  const targetBatter = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.role === '타자' && p.rosterTier === '1군'
  )!;
  const origGrowth = targetBatter.growthCurveProfile;
  const origService = targetBatter.serviceYears;
  const draft = playerToEditorDraft(targetBatter);
  draft.isTwoWay = true;
  draft.twoWaySecondaryPosition = 'DH';
  draft.growthCurveProfile = '철강왕';
  draft.serviceYears = 9;
  draft.clubTenureSeasons = 8;

  const afterPlayer = applyPlayerEditToCareer(career, draft, 'INGAME');
  career = afterPlayer.nextCareer;
  assert.equal(career.players[targetBatter.id].isTwoWay, true);
  assert.equal(career.players[targetBatter.id].growthCurveProfile, '철강왕');
  assert.equal(career.players[targetBatter.id].serviceYears, 9);
  career = undoLastEditorChangeInCareer(career).nextCareer;
  assert.equal(career.players[targetBatter.id].growthCurveProfile, origGrowth);
  assert.equal(career.players[targetBatter.id].serviceYears, origService);

  // 3. Season stats edit + Undo
  const beforeStats = { ...(career.players[targetBatter.id].stats as BatterStats) };
  career = applyPlayerSeasonStatsEditInCareer(career, targetBatter.id, {
    kind: '타자',
    stats: { G: 50, PA: 220, AB: 200, H: 70, B2: 15, B3: 2, HR: 18, RBI: 55, R: 45, SB: 10, BB: 20, SO: 35 },
  }).nextCareer;
  assert.equal((career.players[targetBatter.id].stats as BatterStats).HR, 18);
  career = undoLastEditorChangeInCareer(career).nextCareer;
  assert.equal((career.players[targetBatter.id].stats as BatterStats).HR, beforeStats.HR);

  // 4. Bulk team action + Undo
  const sampleId = targetBatter.id;
  career.players[sampleId].fatigue = 88;
  career.players[sampleId].injury = {
    id: 'test-inj-1',
    playerId: sampleId,
    playerName: targetBatter.name,
    teamId: 'LG',
    description: '테스트 부상',
    severity: '보통',
    daysTotal: 14,
    daysRemaining: 14,
    occurredRound: 1,
    occurredDate: '2027-04-01',
  };
  career = applyBulkTeamActionInCareer(career, 'LG', 'PEAK_CONDITION').nextCareer;
  assert.equal(career.players[sampleId].injury, null);
  assert.equal(career.players[sampleId].fatigue, 0);
  assert.equal(career.players[sampleId].morale, '만족');
  career = undoLastEditorChangeInCareer(career).nextCareer;
  assert.equal(career.players[sampleId].fatigue, 88);
  assert(career.players[sampleId].injury !== null, 'Undo must restore injury');

  // 5. Stadium spec edit + Undo
  const lgStId = career.stadiumSystem?.teamOps?.LG?.currentStadiumId;
  assert(lgStId, 'LG stadium should exist');
  const origCenter = career.stadiumSystem!.stadiums[lgStId!].dimensions.centerM;
  career = applyStadiumSpecEditInCareer(career, 'LG', {
    maxCapacity: 30000,
    leftM: 102,
    leftCenterM: 120,
    centerM: 128,
    rightCenterM: 120,
    rightM: 102,
    fenceHeightM: 3.2,
    stadiumType: '돔구장',
    turfType: '하이브리드잔디',
    facilityGrade: 5,
    aging: 5,
    fanSatisfaction: 95,
    pfRuns: 1.05,
    pfHits: 1.03,
    pfHr: 1.08,
  }).nextCareer;
  assert.equal(career.stadiumSystem!.stadiums[lgStId!].dimensions.centerM, 128);
  assert.equal(career.stadiumSystem!.stadiums[lgStId!].stadiumType, '돔구장');
  career = undoLastEditorChangeInCareer(career).nextCareer;
  assert.equal(career.stadiumSystem!.stadiums[lgStId!].dimensions.centerM, origCenter);

  // 6. Club status edit + Undo
  const origTrust = career.ownerEval?.ownerTrust ?? 70;
  career = applyClubStatusEditInCareer(career, {
    ownerTrust: 99,
    clearFired: false,
    analyticsStaffBonus: 8,
    tradeDeadlineRound: 125,
  }).nextCareer;
  assert.equal(career.ownerEval?.ownerTrust, 99);
  assert.equal(career.analyticsStaffBonus, 8);
  assert.equal(career.tradeDeadlineRound, 125);
  career = undoLastEditorChangeInCareer(career).nextCareer;
  assert.equal(career.ownerEval?.ownerTrust ?? 70, origTrust);

  // 7. Draft tools + Undo
  if (career.draftState?.candidates?.length) {
    const firstCand = career.draftState.candidates[0];
    const origCandName = firstCand.name;
    career = applyDraftCandidateEditInCareer(career, firstCand.id, {
      name: '에디터슈퍼루키',
      school: '서울고',
      position: 'SS',
      ability: 78,
      potential: 96,
      isTwoWay: true,
      twoWaySecondaryPosition: 'DH',
      revealFull: true,
    }).nextCareer;
    assert.equal(career.draftState.candidates[0].name, '에디터슈퍼루키');
    assert.equal(career.draftState.candidates[0].potential, 96);
    career = undoLastEditorChangeInCareer(career).nextCareer;
    assert.equal(career.draftState.candidates[0].name, origCandName);

    career = applyDraftRevealAllInCareer(career).nextCareer;
    assert(career.draftState.candidates.every((c) => c.scoutAccuracy === '정밀'));
    career = undoLastEditorChangeInCareer(career).nextCareer;

    const origOrder = [...career.draftState.draftOrder];
    const swapped = [...origOrder];
    [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
    career = applyDraftOrderEditInCareer(career, swapped).nextCareer;
    assert.equal(career.draftState.draftOrder[0], origOrder[1]);
    career = undoLastEditorChangeInCareer(career).nextCareer;
    assert.equal(career.draftState.draftOrder[0], origOrder[0]);
  }

  // 8. Retired number add + edit + remove + Undo
  const countLgRet = (c: typeof career) =>
    (c.leagueHistory?.retiredNumbers ?? []).filter((r) => r.teamId === 'LG').length;
  const origRetCount = countLgRet(career);
  career = applyRetiredNumberEditorActionInCareer(career, {
    kind: 'ADD',
    teamId: 'LG',
    number: 77,
    playerName: '테스트레전드',
    position: 'CF',
    retiredSeason: 2027,
    careerSummary: '에디터 테스트',
  }).nextCareer;
  assert.equal(countLgRet(career), origRetCount + 1);
  career = applyRetiredNumberEditorActionInCareer(career, {
    kind: 'EDIT',
    teamId: 'LG',
    number: 77,
    playerName: '수정레전드',
    careerSummary: '수정된 업적',
  }).nextCareer;
  assert.equal(
    career.leagueHistory?.retiredNumbers.find((r) => r.teamId === 'LG' && r.number === 77)?.playerName,
    '수정레전드'
  );
  career = applyRetiredNumberEditorActionInCareer(career, {
    kind: 'REMOVE',
    teamId: 'LG',
    number: 77,
  }).nextCareer;
  assert.equal(countLgRet(career), origRetCount);
  career = undoLastEditorChangeInCareer(career).nextCareer;
  assert.equal(countLgRet(career), origRetCount + 1);
  career = undoLastEditorChangeInCareer(career).nextCareer;
  career = undoLastEditorChangeInCareer(career).nextCareer;
  assert.equal(countLgRet(career), origRetCount);

  // 2-b. Regression: player with v18Ratings.batting.speed === 100 can be edited & saved cleanly
  const speed100Player = career.players[targetBatter.id];
  if (speed100Player.v18Ratings?.batting) {
    speed100Player.v18Ratings.batting.speed = 100;
  }
  const speedDraft = playerToEditorDraft(speed100Player);
  speedDraft.ootpRatings.baserunning.speed = 100;
  speedDraft.speedProxy = 100;
  speedDraft.ootpRatings.baserunning.stealAbility = 95;
  const savedSpeed100 = applyPlayerEditToCareer(career, speedDraft, 'INGAME');
  assert.equal(savedSpeed100.nextCareer.players[targetBatter.id].ootpRatings?.baserunning.speed, 100);
  assert.equal(savedSpeed100.nextCareer.players[targetBatter.id].ootpRatings?.baserunning.stealAbility, 95);

  // 2-c. Regression: editing an already-two-way player must NOT wipe custom OOTP sub-ratings
  const twoWayInit = playerToEditorDraft(savedSpeed100.nextCareer.players[targetBatter.id]);
  twoWayInit.isTwoWay = true;
  twoWayInit.twoWaySecondaryPosition = 'DH';
  const becameTwoWay = applyPlayerEditToCareer(savedSpeed100.nextCareer, twoWayInit, 'INGAME').nextCareer;
  const twoWayFollowUp = playerToEditorDraft(becameTwoWay.players[targetBatter.id]);
  twoWayFollowUp.ootpRatings.batting!.hrPower = { cur: 97, pot: 98 };
  twoWayFollowUp.ootpRatings.baserunning.speed = 96;
  const savedTwoWayCustom = applyPlayerEditToCareer(becameTwoWay, twoWayFollowUp, 'INGAME').nextCareer;
  assert.equal(
    savedTwoWayCustom.players[targetBatter.id].ootpRatings?.batting?.hrPower.cur,
    97,
    'Custom batting sub-rating on an already-two-way player must not be wiped on subsequent edits'
  );
  assert.equal(
    savedTwoWayCustom.players[targetBatter.id].ootpRatings?.baserunning.speed,
    96,
    'Custom baserunning sub-rating on an already-two-way player must not be wiped on subsequent edits'
  );

  console.log('ALL EXPANDED EDITOR TESTS PASSED');
}

run();
