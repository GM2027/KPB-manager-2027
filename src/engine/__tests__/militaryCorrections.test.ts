import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  assumeUnknownMilitaryStatusInPlace,
  canPlayerEnlistMilitary,
  VERIFIED_COMPLETED_MILITARY_BY_ID,
} from '../militaryEngine';

function run() {
  const career = createNewCareer({ teamId: 'LG', seed: 2027, skipPreGameEditor: true });

  // 1. All 65 verified completed-military players in the roster must be resolved (군필 or 면제)
  const entries = Object.entries(VERIFIED_COMPLETED_MILITARY_BY_ID);
  assert.equal(entries.length, 65, 'Expected 65 verified military corrections');

  for (const [id, expected] of entries) {
    const p = career.players[id];
    assert.ok(p, `Player ${id} must exist in 2027 roster`);
    assert.equal(
      p.militaryStatus,
      expected.status,
      `${p.teamId} ${p.name} (${id}) expected ${expected.status}, got ${p.militaryStatus}`
    );
    assert.equal(
      canPlayerEnlistMilitary(p),
      false,
      `${p.teamId} ${p.name} (${id}) must NOT be eligible for enlistment`
    );
  }

  // 2. Existing save migration safely upgrades old assumed '미필' without touching manual editor overrides
  const sample = structuredClone(career.players['2026-WO-2']); // 이주훈
  sample.militaryStatus = '미필';
  sample.militaryChangedInGame = false;
  assumeUnknownMilitaryStatusInPlace(sample, 2027);
  assert.equal(sample.militaryStatus, '군필', 'Legacy save mislabeled 미필 must be upgraded to 군필');

  const edited = structuredClone(career.players['2026-WO-2']);
  edited.militaryStatus = '미필';
  edited.militaryChangedInGame = true;
  assumeUnknownMilitaryStatusInPlace(edited, 2027);
  assert.equal(edited.militaryStatus, '미필', 'Manual editor override must be preserved');

  console.log(`ALL MILITARY CORRECTION TESTS PASSED (${entries.length} players verified)`);
}

run();
