import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  doesTeamOwnSpecificDraftPick,
  getTeamOwnedUpcomingDraftPicks,
  recordDraftPickTradeInPlace,
} from '../leagueLifeEngine';
import {
  computeSuggestedTradeCashAdjustment,
  evaluateTradeProposal,
  executeTradeProposal,
  projectedDraftSlotForTeam,
} from '../transactions';

function run() {
  // Base career: LG (상위권) managing trades during regular season (open window)
  let career = createNewCareer({ teamId: 'LG', seed: 2027, skipPreGameEditor: true });

  // 1. Setup: LG acquires 키움 1R (bottom-tier projected top pick) and 삼성 acquires 한화 2R
  recordDraftPickTradeInPlace(career, 1, '키움', 'LG', '2027-04-10');
  recordDraftPickTradeInPlace(career, 2, '한화', '삼성', '2027-04-11');

  const lgOwned = getTeamOwnedUpcomingDraftPicks(career, 'LG');
  assert(
    lgOwned.some((p) => p.round === 1 && p.originalTeamId === 'LG') &&
      lgOwned.some((p) => p.round === 1 && p.originalTeamId === '키움'),
    'LG must own both own 1R and acquired 키움 1R'
  );
  assert(
    lgOwned.some((p) => p.round === 4 && p.originalTeamId === 'LG') &&
      lgOwned.some((p) => p.round === 5 && p.originalTeamId === 'LG'),
    'Holdings must include rounds 4 and 5'
  );

  // 2. Valuation reflects actual originalTeamId projected slot
  const kiwoomSlot = projectedDraftSlotForTeam(career, '키움');
  const lgSlot = projectedDraftSlotForTeam(career, 'LG');
  assert(kiwoomSlot < lgSlot, `Expected 키움 slot (${kiwoomSlot}) < LG slot (${lgSlot})`);

  const evalKiwoom1R = evaluateTradeProposal(career, '삼성', [], [], 0, null, {
    giveDraftPicks: [{ round: 1, originalTeamId: '키움' }],
    receiveDraftPicks: [{ round: 1, originalTeamId: '삼성' }],
  });
  const evalLg1R = evaluateTradeProposal(career, '삼성', [], [], 0, null, {
    giveDraftPicks: [{ round: 1, originalTeamId: 'LG' }],
    receiveDraftPicks: [{ round: 1, originalTeamId: '삼성' }],
  });
  assert(
    evalKiwoom1R.giveScore > evalLg1R.giveScore,
    `Acquired top-slot 키움 1R (${evalKiwoom1R.giveScore}) must be valued higher than LG 1R (${evalLg1R.giveScore})`
  );

  // 3. Re-trade acquired 키움 1R + LG 4R for 삼성 1R + 한화 2R(acquired by 삼성) — pure pick-for-pick multi-pick swap!
  const multiSwapEval = evaluateTradeProposal(career, '삼성', [], [], 0, null, {
    giveDraftPicks: [
      { round: 1, originalTeamId: '키움' },
      { round: 3, originalTeamId: 'LG' },
      { round: 4, originalTeamId: 'LG' },
    ],
    receiveDraftPicks: [
      { round: 1, originalTeamId: '삼성' },
      { round: 2, originalTeamId: '한화' },
    ],
  });
  assert.equal(multiSwapEval.decision, '수락', `Expected multi-pick swap accepted, got: ${multiSwapEval.reason}`);

  const executed = executeTradeProposal(career, '삼성', [], [], 0, null, false, {
    giveDraftPicks: [
      { round: 1, originalTeamId: '키움' },
      { round: 3, originalTeamId: 'LG' },
      { round: 4, originalTeamId: 'LG' },
    ],
    receiveDraftPicks: [
      { round: 1, originalTeamId: '삼성' },
      { round: 2, originalTeamId: '한화' },
    ],
  });
  career = executed.nextCareer;

  // Verify exact ownership after multi-pick acquired re-trade
  assert.equal(doesTeamOwnSpecificDraftPick(career, 'LG', 1, 'LG'), true, 'LG must still own own 1R');
  assert.equal(doesTeamOwnSpecificDraftPick(career, '삼성', 1, '키움'), true, '삼성 must now own 키움 1R');
  assert.equal(doesTeamOwnSpecificDraftPick(career, 'LG', 1, '삼성'), true, 'LG must now own 삼성 1R');
  assert.equal(doesTeamOwnSpecificDraftPick(career, 'LG', 2, '한화'), true, 'LG must now own 한화 2R');
  assert.equal(doesTeamOwnSpecificDraftPick(career, '삼성', 3, 'LG'), true, '삼성 must now own LG 3R');
  assert.equal(doesTeamOwnSpecificDraftPick(career, '삼성', 4, 'LG'), true, '삼성 must now own LG 4R');

  // Verify draftState.pickProvenance synced immediately
  const provKiwoom1R = career.draftState.pickProvenance?.find(
    (p) => p.round === 1 && p.originalTeamId === '키움'
  );
  assert.equal(provKiwoom1R?.ownerTeamId, '삼성', 'pickProvenance must reflect re-traded 키움 1R owner');

  // Verify news headline formatted cleanly for pick-only trade
  assert(
    career.newsFeed?.[0]?.headline.includes('지명권 트레이드'),
    `Expected clean pick-only headline, got: ${career.newsFeed?.[0]?.headline}`
  );

  // 4. Guards: unowned pick & duplicate pick & 4R/5R spam for top-3 1R
  const unownedEval = evaluateTradeProposal(career, '삼성', [], [], 0, null, {
    giveDraftPicks: [{ round: 1, originalTeamId: '키움' }], // LG already traded this away!
    receiveDraftPicks: [{ round: 2, originalTeamId: '삼성' }],
  });
  assert.equal(unownedEval.decision, '거절', 'Unowned pick must be rejected');

  const dupEval = evaluateTradeProposal(career, '삼성', [], [], 0, null, {
    giveDraftPicks: [
      { round: 1, originalTeamId: 'LG' },
      { round: 1, originalTeamId: 'LG' },
    ],
    receiveDraftPicks: [{ round: 2, originalTeamId: '삼성' }],
  });
  assert.equal(dupEval.decision, '거절', 'Duplicate pick must be rejected');

  // Top-3 1R (키움 1R now owned by 삼성) cannot be acquired with only 4R/5R picks
  const spamEval = evaluateTradeProposal(career, '삼성', [], [], 0, null, {
    giveDraftPicks: [{ round: 5, originalTeamId: 'LG' }],
    receiveDraftPicks: [{ round: 1, originalTeamId: '키움' }],
  });
  assert.equal(spamEval.decision, '거절', '4R/5R spam must not steal top-3 1R');

  // 5. Cash auto-adjustment works for pure pick-for-pick trades
  const cashAdj = computeSuggestedTradeCashAdjustment(career, '두산', [], [], null, null, {
    giveDraftPicks: [{ round: 2, originalTeamId: 'LG' }],
    receiveDraftPicks: [{ round: 2, originalTeamId: '두산' }],
  });
  assert(typeof cashAdj.giveCashBillion === 'number' && typeof cashAdj.receiveCashBillion === 'number');

  // 6. Legacy single-round draftPickRound compatibility still works
  const lgPlayer = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '2군' && !p.injury
  )!;
  const legacyEval = evaluateTradeProposal(career, '두산', [lgPlayer.id], [], 0, 2, {
    receiveDraftPickRound: 2,
  });
  assert(legacyEval.giveScore > 0 && legacyEval.receiveScore > 0, 'Legacy single pick eval must still work');

  console.log('ALL MULTI-DRAFT-PICK TRADE TESTS PASSED');
}

run();
