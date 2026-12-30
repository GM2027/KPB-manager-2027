import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  computeAcquisitionAndTradeScore,
  computeGmHallOfFameScore,
  ensureGmCareerState,
  evaluateGmHallOfFameTitle,
  recordGmSeasonEvaluationInPlace,
  refreshUnemployedGmJobOffers,
  respondToGmExtensionOffer,
} from '../gmCareerEngine';
import {
  buildYearlySalarySchedule,
  computePlayerContractPreference,
  evaluateLongTermNegotiationStep,
  previewLongTermContractCapImpact,
  runAiStructuredLongTermExtensionsInPlace,
  signStructuredLongTermContract,
  verifyPlayerIncentiveConditionAchieved,
} from '../longTermContractEngine';
import {
  advanceRehabStageProgressInPlace,
  approveRehabFirstTeamActivation,
  hydrateInjuryRehabStateInPlace,
  isPlayerBlockedFromFirstTeamByRehab,
  tickPostInjurySharpnessInPlace,
  togglePlayerRehabDelegation,
} from '../injuryRehabEngine';
import {
  answerMediaInterview,
  queueMediaInterviewInPlace,
  skipMediaInterview,
} from '../mediaInterviewEngine';
import {
  computeLiveOwnerEvaluationReport,
  exercisePlayerOption,
} from '../franchiseSystems';
import { acceptGmJobOffer } from '../deepFranchise';
import { callUpPlayer, updateRosterPlacement } from '../transactions';
import { simulateNextRegularGame } from '../simulator';
import { SeededRng } from '../rng';
import type { BatterStats } from '../../types/kbo';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✅ [PASS] ${name}`);
  } catch (err) {
    console.error(`❌ [FAIL] ${name}`);
    throw err;
  }
}

// ============================================================================
// 1. 단장 커리어 시스템 검증
// ============================================================================
runTest('GM Career: 2~5yr contract, 6-factor owner eval, extension approval, firing -> unemployment -> transfer preserving world', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: '김단장', seed: 202701 });
  const gm = ensureGmCareerState(career);

  assert.ok(gm.contractYears >= 2 && gm.contractYears <= 5, 'GM contract years must be 2~5');
  assert.equal(gm.employmentStatus, '재임중');
  assert.ok(gm.stints.length >= 1, 'Initial GM stint recorded');

  const liveEval = computeLiveOwnerEvaluationReport(career);
  assert.ok(typeof liveEval.acquisitionScore === 'number', '6th factor acquisitionScore must exist');
  assert.ok(liveEval.acquisitionScore! >= 0 && liveEval.acquisitionScore! <= 10);
  const acqRes = computeAcquisitionAndTradeScore(career, 'LG');
  assert.ok(acqRes.score >= 0 && acqRes.score <= 10);

  // Simulate strong season evaluation -> pending extension offer (MUST NOT auto-extend without approval)
  gm.contractEndSeason = career.season;
  recordGmSeasonEvaluationInPlace(career, {
    grade: 'S',
    verdict: '우승',
    totalScore: 95,
    acquisitionScore: 9,
    isFired: false,
  });
  assert.ok(gm.pendingExtensionOffer, 'Pending extension offer generated for expiring contract');
  const endBeforeApproval = gm.contractEndSeason;
  assert.equal(endBeforeApproval, career.season, 'Contract end season must not auto-extend before user approval');

  const extRes = respondToGmExtensionOffer(career, true);
  assert.ok(extRes.backupSnapshot, 'Extension approval must create backup snapshot');
  assert.ok(
    extRes.nextCareer.gmCareer!.contractEndSeason > endBeforeApproval,
    'User approval extends GM contract end season'
  );
  assert.equal(extRes.nextCareer.gmCareer!.pendingExtensionOffer, null);

  // Hall of Fame score & title
  extRes.nextCareer.gmCareer!.championships = 1;
  extRes.nextCareer.gmCareer!.careerWins = 88;
  extRes.nextCareer.gmCareer!.careerLosses = 52;
  const hofScore = computeGmHallOfFameScore(extRes.nextCareer.gmCareer!);
  assert.ok(hofScore > 0, 'HOF score computed');
  const hofTitle = evaluateGmHallOfFameTitle(extRes.nextCareer.gmCareer!);
  assert.equal(hofTitle.score, hofScore);

  // Firing in next season -> Unemployment (no game over) -> Refresh offers -> Transfer preserving league history & players
  const firedCareer = structuredClone(extRes.nextCareer);
  firedCareer.season += 1;
  const totalPlayersBefore = Object.keys(firedCareer.players).length;
  recordGmSeasonEvaluationInPlace(firedCareer, {
    grade: 'F',
    verdict: '경질',
    totalScore: 22,
    acquisitionScore: 2,
    isFired: true,
  });
  assert.equal(firedCareer.gmCareer!.employmentStatus, '무직', 'Fired GM enters unemployed state without game over');

  const refreshed = refreshUnemployedGmJobOffers(firedCareer);
  assert.ok(refreshed.offers.length >= 2, 'Unemployed GM receives external club job offers');
  for (const offer of refreshed.offers) {
    assert.ok(offer.contractYears >= 2 && offer.contractYears <= 5, 'Offer contractYears 2~5');
    assert.ok(Boolean(offer.ownerPersonality), 'Offer includes ownerPersonality');
    assert.ok((offer.currentPowerOvr ?? 0) > 0, 'Offer includes currentPowerOvr');
    assert.notEqual(offer.teamId, firedCareer.playerTeamId, 'Offer must be from another club');
  }

  const targetOffer = refreshed.offers[0];
  const transferred = acceptGmJobOffer(refreshed.nextCareer, targetOffer.id);
  assert.equal(transferred.nextCareer.playerTeamId, targetOffer.teamId, 'User transferred to new club');
  assert.equal(transferred.nextCareer.gmCareer!.employmentStatus, '재임중');
  assert.equal(
    Object.keys(transferred.nextCareer.players).length,
    totalPlayersBefore,
    'All league players preserved after club transfer'
  );
  assert.equal(
    transferred.nextCareer.gmCareer!.championships,
    1,
    'Previous GM career championships preserved after club transfer'
  );
  assert.ok(
    (transferred.nextCareer.pendingMediaInterviews ?? []).some((iv) => iv.triggerType === 'GM_TRANSFER_OR_FIRED'),
    'Club transfer queues contextual media interview'
  );
});

// ============================================================================
// 2. 장기계약 시스템 심화 검증
// ============================================================================
runTest('Long-Term Contracts: preferences, salary schedules, cap preview, mutual option & one-time buyout, verified incentives, AI extensions', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: '김단장', seed: 202702 });
  career.finances.cashBalanceBillion = 200;

  const myDomestic = Object.values(career.players).filter(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  );
  const youngProspect = myDomestic.find((p) => p.age <= 26) ?? myDomestic[0];
  const starPlayer = [...myDomestic].sort((a, b) => b.ability - a.ability)[0];

  const youngPref = computePlayerContractPreference(career, youngProspect);
  const starPref = computePlayerContractPreference(career, starPlayer);
  assert.ok(youngPref.estimatedMarketAavBillion > 0);
  assert.ok(starPref.preferredMinYears >= 1);

  // Salary schedules sum accurately
  for (const structure of ['균등', '프론트로드', '백로드'] as const) {
    const sched = buildYearlySalarySchedule(4, 40, structure);
    assert.equal(sched.length, 4);
    const sum = Number(sched.reduce((a, b) => a + b, 0).toFixed(1));
    assert.ok(Math.abs(sum - 40) <= 0.2, `Schedule ${structure} sum=${sum} must match 40`);
  }
  const front = buildYearlySalarySchedule(4, 40, '프론트로드');
  const back = buildYearlySalarySchedule(4, 40, '백로드');
  assert.ok(front[0] > front[3], 'Front-loaded starts higher');
  assert.ok(back[3] > back[0], 'Back-loaded ends higher');

  // Make starPlayer FA to test signing bonus + mutual option + buyout + cap preview + zero double spend
  starPlayer.formerTeamId = 'LG';
  starPlayer.rosterTier = 'FA';
  starPlayer.serviceYears = 8;
  starPlayer.registrationDays = 8 * 145;
  const salaries = buildYearlySalarySchedule(4, 72, '프론트로드');
  const proposal = {
    years: 4,
    signingBonusBillion: 22,
    annualSalariesByYear: salaries,
    salaryStructure: '프론트로드' as const,
    incentiveTotalBillion: 6,
    incentiveConditionCode: starPlayer.role === '투수' ? ('IP_140' as const) : ('PA_450' as const),
    optionType: '상호옵션' as const,
    optionYearSalaryBillion: 16,
    optionBuyoutBillion: 1.5,
  };

  const preview = previewLongTermContractCapImpact(career, 'LG', starPlayer, proposal);
  assert.equal(preview.yearlySchedule.length, 4);
  assert.equal(preview.totalGuaranteedBillion, 95.5); // 72 base + 22 bonus + 1.5 buyout
  assert.equal(preview.maxPotentialTotalBillion, 116); // 72 base + 22 bonus + 6 incentive + 16 option year

  const evalStep = evaluateLongTermNegotiationStep(career, starPlayer, proposal, 1);
  assert.ok(typeof evalStep.accepted === 'boolean' && evalStep.acceptanceScore >= 0);

  const cashBeforeSign = career.finances.cashBalanceBillion ?? 0;
  const signed = signStructuredLongTermContract(career, starPlayer.id, proposal);
  assert.ok(signed.backupSnapshot, 'Signing creates backup snapshot');
  const signedPlayer = signed.nextCareer.players[starPlayer.id];
  assert.equal(signedPlayer.contract.optionType, '상호옵션');
  assert.equal(signedPlayer.contract.optionBuyoutBillion, 1.5);
  assert.equal(signedPlayer.contract.annualSalariesByYear?.length, 4);
  assert.equal(
    Number((cashBeforeSign - (signed.nextCareer.finances.cashBalanceBillion ?? 0)).toFixed(2)),
    22,
    'Signing bonus deducted exactly once (zero duplicate spend)'
  );

  // Decline mutual option -> exact one-time buyout deduction
  const cashBeforeBuyout = signed.nextCareer.finances.cashBalanceBillion ?? 0;
  const declined = exercisePlayerOption(signed.nextCareer, starPlayer.id, false);
  assert.equal(
    Number((cashBeforeBuyout - (declined.nextCareer.finances.cashBalanceBillion ?? 0)).toFixed(2)),
    1.5,
    'Declining option deducts exact buyout once'
  );
  assert.equal(declined.nextCareer.players[starPlayer.id].contract.optionType, '없음');

  // Verified stat-based incentive condition check
  const testBatter = myDomestic.find((p) => p.role === '타자')!;
  (testBatter.stats as BatterStats).PA = 200;
  (testBatter.stats as BatterStats).HR = 5;
  assert.equal(
    verifyPlayerIncentiveConditionAchieved(testBatter, 'PA_450'),
    false,
    'Unmet incentive condition must NOT pay out'
  );
  (testBatter.stats as BatterStats).PA = 480;
  assert.equal(
    verifyPlayerIncentiveConditionAchieved(testBatter, 'PA_450'),
    true,
    'Achieved incentive condition must verify true'
  );

  // AI structured long-term extensions run safely
  const aiCareer = createNewCareer({ teamId: 'LG', gmName: '김단장', seed: 202703 });
  const aiSummaries = runAiStructuredLongTermExtensionsInPlace(aiCareer, new SeededRng(202703));
  assert.ok(Array.isArray(aiSummaries), 'AI structured long-term extension routine runs cleanly');
});

// ============================================================================
// 3. 부상 후 재활 시스템 검증
// ============================================================================
runTest('Injury Rehab: 7-stage pipeline, 1군 block, delegation + user final activation approval, permanent history, post-injury rust, minor injury protection', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: '김단장', seed: 202704 });
  const target = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.rosterTier === '1군' && p.role === '타자'
  )!;
  const origAbility = target.ability;
  const origPotential = target.potential;

  // Assign 35-day long injury and place in 2군 rehab
  target.rosterTier = '2군';
  target.gameDayActive = false;
  target.injury = {
    id: 'inj-test-long',
    playerId: target.id,
    playerName: target.name,
    teamId: 'LG',
    description: '우측 햄스트링 부분 파열',
    severity: '장기',
    daysTotal: 35,
    daysRemaining: 30,
    occurredRound: 10,
    occurredDate: '2027-04-10',
  };
  hydrateInjuryRehabStateInPlace(career, target);

  assert.equal(target.injury.bodyPart, '햄스트링');
  assert.ok((target.injury.rehabStage ?? 0) >= 1 && (target.injury.rehabStage ?? 0) <= 6);
  assert.ok(Boolean(target.injury.estimatedReturnDate));
  assert.ok(Boolean(target.injury.medicalOpinion));
  assert.ok(Boolean(target.injury.coachOpinion));
  assert.equal(isPlayerBlockedFromFirstTeamByRehab(target), true, 'Stage 1~6 blocks 1군 callup');

  // Verify callUpPlayer & updateRosterPlacement block 1군 activation during rehab
  assert.throws(() => callUpPlayer(career, target.id), /재활/);
  assert.throws(() => updateRosterPlacement(career, target.id, { rosterTier: '1군' }), /재활/);

  // Toggle rehab delegation
  const delegated = togglePlayerRehabDelegation(career, target.id, true);
  assert.equal(delegated.nextCareer.players[target.id].injury!.rehabDelegated, true);

  // Advance rehab all the way to stage 7 -> must hold for user activation approval
  const pRef = delegated.nextCareer.players[target.id];
  for (let i = 0; i < 40; i++) {
    advanceRehabStageProgressInPlace(delegated.nextCareer, pRef, 1, 0.5);
  }
  assert.equal(pRef.injury!.rehabStage, 7, 'Reaches stage 7 (1군 복귀 가능)');
  assert.equal(pRef.injury!.awaitingUserActivation, true, 'Waits for user final 1군 activation approval');

  // User approves final 1군 activation
  const activated = approveRehabFirstTeamActivation(delegated.nextCareer, target.id);
  const actPlayer = activated.nextCareer.players[target.id];
  assert.equal(actPlayer.injury, null, 'Injury cleared on user approval');
  assert.ok((actPlayer.injuryHistoryRecords?.length ?? 0) >= 1, 'Permanent injury history archived on player');
  assert.equal(actPlayer.injuryHistoryRecords![0].bodyPart, '햄스트링');
  assert.ok(actPlayer.postInjuryRust && actPlayer.postInjuryRust.gamesRemaining > 0, 'Post-long-injury rust created');

  const initialSharpness = actPlayer.postInjuryRust!.sharpnessPct;
  tickPostInjurySharpnessInPlace(actPlayer);
  assert.ok(
    !actPlayer.postInjuryRust || actPlayer.postInjuryRust.sharpnessPct >= initialSharpness,
    'Post-injury sharpness recovers gradually'
  );

  // Minor injury must not degrade ability/potential excessively
  const minorTarget = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.id !== target.id && p.rosterTier === '1군'
  )!;
  const minorAb = minorTarget.ability;
  const minorPot = minorTarget.potential;
  minorTarget.injury = {
    id: 'inj-test-minor',
    playerId: minorTarget.id,
    playerName: minorTarget.name,
    teamId: 'LG',
    description: '좌측 손가락 타박상',
    severity: '경미',
    daysTotal: 5,
    daysRemaining: 0,
    occurredRound: 12,
    occurredDate: '2027-04-12',
  };
  hydrateInjuryRehabStateInPlace(career, minorTarget);
  assert.equal(minorTarget.ability, minorAb, 'Minor injury does not slash ability');
  assert.equal(minorTarget.potential, minorPot, 'Minor injury does not slash potential');
  assert.ok(origAbility > 0 && origPotential > 0);
});

// ============================================================================
// 4. 언론 인터뷰 시스템 검증
// ============================================================================
runTest('Media Interviews: contextual triggers, non-repetition, realistic impacts WITHOUT touching ratings/game results, skip minor', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: '김단장', seed: 202705 });
  const ratingSnapshotBefore = Object.fromEntries(
    Object.values(career.players).map((p) => [p.id, `${p.ability}/${p.potential}`])
  );
  const gamesBefore = career.gamesLedger.length;

  const iv1 = queueMediaInterviewInPlace(career, 'BIG_FA_SIGNING', {
    playerName: '홍길동',
    detailNote: '4년 60억 원 대형 FA 영입',
  });
  assert.ok(iv1, 'BIG_FA_SIGNING interview queued');
  assert.ok(iv1!.choices.length >= 3 && iv1!.choices.length <= 4, '3~4 tone choices provided');

  const iv2 = queueMediaInterviewInPlace(career, 'WIN_STREAK', {
    streakCount: 6,
  });
  assert.ok(iv2, 'WIN_STREAK interview queued');
  assert.notEqual(iv1!.templateId, iv2!.templateId, 'Templates do not repeat');

  // Answer first interview
  const chosen = iv1!.choices[0];
  const answered = answerMediaInterview(career, iv1!.id, chosen.id);
  assert.ok(answered.backupSnapshot, 'Answering creates backup snapshot');
  assert.equal(answered.nextCareer.mediaInterviewHistory?.length, 1, 'Archived in interview history');
  assert.ok(
    (answered.nextCareer.newsFeed ?? []).some(
      (n) => n.headline.includes('인터뷰') || n.body.includes(chosen.pressReactionBody.slice(0, 12))
    ),
    'Published to club news'
  );

  // Assert ZERO artificial manipulation of player ratings or game results
  assert.equal(answered.nextCareer.gamesLedger.length, gamesBefore, 'Game results untouched by interview');
  for (const p of Object.values(answered.nextCareer.players)) {
    assert.equal(
      `${p.ability}/${p.potential}`,
      ratingSnapshotBefore[p.id],
      `Player ${p.name} ability/potential must NEVER be altered by media interview`
    );
  }

  // Skip minor interview
  const minorIv = answered.nextCareer.pendingMediaInterviews!.find((x) => x.importance === 'minor');
  if (minorIv) {
    const skipped = skipMediaInterview(answered.nextCareer, minorIv.id);
    assert.ok(
      !skipped.nextCareer.pendingMediaInterviews!.some((x) => x.id === minorIv.id),
      'Minor interview skipped cleanly'
    );
  }
});

// ============================================================================
// 5. 기존 세이브 하위 호환성 & 시즌 진행 검증
// ============================================================================
runTest('Legacy Save Compatibility: stripping all new fields hydrates cleanly and simulates rounds without errors', () => {
  const legacySave = createNewCareer({ teamId: 'SSG', gmName: '레거시단장', seed: 202706 });
  delete legacySave.gmCareer;
  delete legacySave.pendingMediaInterviews;
  delete legacySave.mediaInterviewHistory;
  delete legacySave.usedInterviewTemplateIds;
  for (const p of Object.values(legacySave.players)) {
    delete p.injuryHistoryRecords;
    delete p.postInjuryRust;
    delete p.contract.annualSalariesByYear;
    delete p.contract.optionBuyoutBillion;
    delete p.contract.incentiveConditionCode;
  }

  const gm = ensureGmCareerState(legacySave);
  assert.ok(gm.contractYears >= 2 && gm.contractYears <= 5);

  let cur = legacySave;
  cur.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 5; i++) {
    cur = simulateNextRegularGame(cur).nextCareer;
  }
  assert.ok(cur.gamesPlayed >= 5, 'Legacy save advances cleanly through rounds');
});

console.log('\n🎉 ALL GM CAREER / LONG-TERM CONTRACT / REHAB / MEDIA INTERVIEW TESTS PASSED!');
