import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  buildYearlySalarySchedule,
  computePlayerContractPreference,
  evaluateLongTermNegotiationStep,
  signStructuredLongTermContract,
} from '../longTermContractEngine';
import {
  getTeamExternalFaSigningCount,
  MAX_EXTERNAL_FA_PER_CLUB,
} from '../faCompetitionEngine';
import { buildFaListing } from '../transactions';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✅ [PASS] ${name}`);
  } catch (err) {
    console.error(`❌ [FAIL] ${name}`);
    throw err;
  }
}

function makeExternalFaAce(career: ReturnType<typeof createNewCareer>, playerId: string, annualSalary: number) {
  const p = career.players[playerId];
  assert.ok(p, `Player ${playerId} must exist`);
  p.formerTeamId = p.teamId;
  p.rosterTier = 'FA';
  p.serviceYears = 8;
  p.registrationDays = 8 * 145;
  p.faQualificationCount = 0;
  p.contract = {
    ...p.contract,
    years: 1,
    yearsRemaining: 0,
    annualSalary,
    isFAEligible: true,
    faGrade: 'A',
  };
  p.previousAnnualSalary = annualSalary;
  return p;
}

runTest('Structured FA rejects lowball 4yr 47.5B offer for elite external FA ace (문동준)', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: 'FA검증단장', seed: 202799, skipPreGameEditor: true });
  career.phase = 'OFFSEASON';
  career.finances.cashBalanceBillion = 500;

  const moon = makeExternalFaAce(career, 'v15-0073', 5.0);
  moon.ability = Math.max(moon.ability, 87);
  moon.potential = Math.max(moon.potential, 92);

  const pref = computePlayerContractPreference(career, moon);
  assert.equal(pref.isMarketFa, true);
  assert.equal(pref.isOwnFormerFa, false);
  assert.equal(pref.faGrade, 'A');
  assert.ok((pref.faFairTotalBillion ?? 0) >= 75, `Elite ace fair total must be realistic (>=75B), got ${pref.faFairTotalBillion}`);

  // Lowball 4yr 47.5B proposal (30B base + 12.5B bonus + 5B incentive = 47.5B)
  const lowball = {
    years: 4,
    signingBonusBillion: 12.5,
    salaryStructure: '균등' as const,
    annualSalariesByYear: buildYearlySalarySchedule(4, 30, '균등'),
    incentiveTotalBillion: 5,
    incentiveConditionCode: 'IP_140' as const,
    optionType: '상호옵션' as const,
    optionYearSalaryBillion: 10,
    optionBuyoutBillion: 1.0,
  };

  const evalLow = evaluateLongTermNegotiationStep(career, moon, lowball, 3);
  assert.equal(evalLow.accepted, false, 'Lowball 4yr 47.5B offer for elite FA ace MUST be rejected');
  assert.throws(
    () => signStructuredLongTermContract(career, moon.id, lowball),
    /협상 미타결|FA 협상 결렬/,
    'signStructuredLongTermContract must reject lowball FA ace offer'
  );
});

runTest('Structured External FA enforces A/B compensation protection list AND strict 2-player external FA limit', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: 'FA한도검증', seed: 202798, skipPreGameEditor: true });
  career.phase = 'OFFSEASON';
  career.finances.cashBalanceBillion = 800;

  // Prepare 3 external FA stars from different clubs
  const extCandidates = Object.values(career.players)
    .filter((p) => p.teamId !== 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.ability >= 80 && p.age <= 30)
    .slice(0, 3);
  assert.equal(extCandidates.length, 3, 'Need 3 external stars');

  for (const p of extCandidates) {
    makeExternalFaAce(career, p.id, 4.5);
  }

  const buildFairProposal = (c: typeof career, p: (typeof extCandidates)[number]) => {
    const pref = computePlayerContractPreference(c, p);
    const listing = buildFaListing(c, p)!;
    const yrs = Math.min(pref.maxRealisticYears ?? 4, listing.fairYears);
    const targetTotal = Math.ceil((pref.faFairTotalBillion ?? listing.fairTotalBillion) * 1.15);
    const bonus = Number((targetTotal * 0.3).toFixed(1));
    const inc = Number((targetTotal * 0.08).toFixed(1));
    const base = Number((targetTotal - bonus - inc).toFixed(1));
    return {
      years: yrs,
      signingBonusBillion: bonus,
      salaryStructure: '프론트로드' as const,
      annualSalariesByYear: buildYearlySalarySchedule(yrs, base, '프론트로드'),
      incentiveTotalBillion: inc,
      incentiveConditionCode: p.role === '투수' ? ('IP_140' as const) : ('PA_450' as const),
      optionType: '상호옵션' as const,
      optionYearSalaryBillion: Number((targetTotal / yrs).toFixed(1)),
      optionBuyoutBillion: 1.5,
    };
  };

  // 1) Sign 1st external FA -> triggers pendingFaProtection AND increments external FA count to 1
  const prop1 = buildFairProposal(career, extCandidates[0]);
  const res1 = signStructuredLongTermContract(career, extCandidates[0].id, prop1);
  let cur = res1.nextCareer;

  assert.equal(getTeamExternalFaSigningCount(cur, 'LG'), 1, 'External FA count must increment to 1');
  assert.ok(cur.pendingFaProtection, 'External A/B-grade FA must trigger pendingFaProtection (보상선수 보호명단)');
  assert.equal(cur.pendingFaProtection.signedPlayerId, extCandidates[0].id);
  assert.equal(cur.players[extCandidates[0].id].contract.optionType, '상호옵션', 'Structured optionType preserved');
  assert.equal(cur.players[extCandidates[0].id].contract.optionBuyoutBillion, 1.5, 'Structured buyout preserved');
  assert.equal(cur.players[extCandidates[0].id].contract.annualSalariesByYear?.length, prop1.years, 'Structured yearly schedule preserved');

  // 2) Attempting 2nd external FA BEFORE clearing pendingFaProtection must be blocked!
  const prop2 = buildFairProposal(cur, extCandidates[1]);
  assert.throws(
    () => signStructuredLongTermContract(cur, extCandidates[1].id, prop2),
    /보호명단/,
    'Cannot sign 2nd external FA while previous FA protection list is still pending'
  );

  // Clear protection list (simulating user submitted protection roster) and sign 2nd external FA
  cur.pendingFaProtection = null;
  const res2 = signStructuredLongTermContract(cur, extCandidates[1].id, prop2);
  cur = res2.nextCareer;
  assert.equal(getTeamExternalFaSigningCount(cur, 'LG'), MAX_EXTERNAL_FA_PER_CLUB, 'External FA count must reach 2/2 limit');
  cur.pendingFaProtection = null;

  // 3) Attempting 3rd external FA via structured long-term contract MUST be blocked by 2-player limit!
  const prop3 = buildFairProposal(cur, extCandidates[2]);
  const eval3 = evaluateLongTermNegotiationStep(cur, extCandidates[2], prop3, 3);
  assert.equal(eval3.accepted, false, 'Negotiation step must reject 3rd external FA');
  assert.throws(
    () => signStructuredLongTermContract(cur, extCandidates[2].id, prop3),
    /외부 FA 영입은 최대 2명/,
    '3rd external FA via structured long-term contract MUST be blocked by KBO 2-player limit'
  );
});

console.log('\n🎉 ALL STRUCTURED FA RULES PARITY TESTS PASSED!');
