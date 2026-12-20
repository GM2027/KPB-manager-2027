import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { updateBatterWorkloadAndMoraleAfterGameInPlace } from '../batterUsageEngine';
import {
  diagnosePlayerDissatisfaction,
  evaluateLeagueWeeklyDissatisfactionInPlace,
  getPlayerDissatisfaction,
} from '../dissatisfactionEngine';
import { SeededRng } from '../rng';

function run() {
  const career = createNewCareer({ teamId: 'LG', seed: 2027, skipPreGameEditor: true });
  career.phase = 'REGULAR_SEASON';
  career.gamesPlayed = 30;

  // 1. OVR 74 1군 bench batter sitting out 15 games should NOT trigger playing-time complaint spam
  const bench74 = Object.values(career.players).find(
    (p) =>
      p.teamId === 'LG' &&
      p.role === '타자' &&
      p.rosterTier === '1군' &&
      !career.teams.LG.lineupOrder.includes(p.id)
  )!;
  bench74.ability = 74;
  bench74.age = 27;
  bench74.dissatisfaction = 20;
  bench74.benchIdleGames = 15;
  const diag74 = diagnosePlayerDissatisfaction(career, bench74);
  assert.equal(
    diag74.causes.includes('출전 기회 부족'),
    false,
    `OVR 74 bench player must not spam playing-time dissatisfaction, got causes: ${diag74.causes.join(', ')}`
  );

  // Even after many idle games via updateBatterWorkloadAndMoraleAfterGameInPlace, dissatisfaction caps at 36 (< 40)
  for (let i = 0; i < 20; i++) {
    updateBatterWorkloadAndMoraleAfterGameInPlace(career, 'LG', `2027-05-${String(i + 1).padStart(2, '0')}`, 31 + i, []);
  }
  assert.ok(
    getPlayerDissatisfaction(bench74) <= 36,
    `OVR 74 bench player idle dissatisfaction must stay <= 36, got ${getPlayerDissatisfaction(bench74)}`
  );

  // 2. OVR 74 2군 non-recently-demoted player should NOT trigger 2군 강등 complaint
  const farm74 = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.rosterTier === '2군' && p.category === '국내'
  )!;
  farm74.ability = 74;
  farm74.age = 26;
  farm74.lastDemotedRound = undefined;
  const diagFarm74 = diagnosePlayerDissatisfaction(career, farm74);
  assert.equal(
    diagFarm74.causes.includes('2군 강등'),
    false,
    `OVR 74 2군 player should not spam 2군 강등 dissatisfaction`
  );

  // 3. OVR 80 starter-caliber player left in 2군 DOES still get 2군 강등 dissatisfaction
  farm74.ability = 80;
  const diagFarm80 = diagnosePlayerDissatisfaction(career, farm74);
  assert.equal(
    diagFarm80.causes.includes('2군 강등'),
    true,
    `OVR 80 starter-caliber player in 2군 must still trigger 2군 강등`
  );

  // 4. Weekly evaluation runs cleanly without flooding complaints
  evaluateLeagueWeeklyDissatisfactionInPlace(career, new SeededRng(12345), '2027-05-25', { force: true });
  const openComplaints = (career.complaints ?? []).filter((c) => !c.resolved);
  assert.ok(openComplaints.length <= 5, `Open complaints must be capped at <= 5, got ${openComplaints.length}`);

  console.log('ALL DISSATISFACTION BALANCE TESTS PASSED');
}

run();
