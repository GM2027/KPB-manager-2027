import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  ensureBenchCoachesInPlace,
  purgeVirtualCoachesAndBackfillRealInPlace,
  REAL_FA_COACH_SEEDS,
  toCoach,
} from '../../data/coachesData';
import { TEAM_IDS } from '../../data/kboTeams';
import { applyCoachEditToCareer } from '../editorEngine';
import { createEmptyPreGameEditorStore } from '../../storage/editorStorage';
import { scoutRealCoaches } from '../franchiseSystems';
import { processCoachMarketOffseasonInPlace } from '../coachMarketEngine';
import { SeededRng } from '../rng';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✅ [PASS] ${name}`);
  } catch (err) {
    console.error(`❌ [FAIL] ${name}`);
    throw err;
  }
}

const SAMPLE_RENAMES: Record<string, string> = {
  박경서: '박경수',
  김종후: '김종호',
  임재훈: '임재현',
  추승욱: '추승우',
};

runTest('Pregame Editor renaming all 100 club coaches produces ZERO duplicate original names in FA', () => {
  const base = createNewCareer({ teamId: 'LG', gmName: '에디터테스터', seed: 202791, skipPreGameEditor: true });
  const store = createEmptyPreGameEditorStore();
  store.coachPatches ??= {};
  const originalNames = new Set<string>();
  let renamedCount = 0;

  for (const tid of TEAM_IDS) {
    for (const c of base.coaches[tid] ?? []) {
      originalNames.add(c.name);
      const newName = SAMPLE_RENAMES[c.name] ?? `${c.name}개명`;
      store.coachPatches[c.id] = {
        teamId: tid,
        name: newName,
        ability: c.ability,
        tacticalRating: c.tacticalRating,
        developmentRating: c.developmentRating,
      };
      renamedCount += 1;
    }
  }
  assert.equal(renamedCount, 100, 'Expected exactly 100 team coaches (10 teams x 10 roles)');

  // Start new career with pregame editor store (no roster patch!)
  const career = createNewCareer({
    teamId: 'LG',
    gmName: '에디터테스터',
    seed: 202791,
    skipPreGameEditor: false,
    preGameEditorStoreOverride: store,
  });

  // Simulate save load / season rollover / real-coach backfill / scouting / offseason market
  ensureBenchCoachesInPlace(career);
  purgeVirtualCoachesAndBackfillRealInPlace(career);

  // Verify edited names exist on teams
  const allTeamCoachNames = new Set(TEAM_IDS.flatMap((tid) => (career.coaches[tid] ?? []).map((c) => c.name)));
  for (const editedName of Object.values(SAMPLE_RENAMES)) {
    assert.ok(allTeamCoachNames.has(editedName), `Edited coach ${editedName} must remain on club staff`);
  }

  // Verify ZERO original names appear in FA coaches
  const faNamesAfterLoad = new Set((career.faCoaches ?? []).map((c) => c.name));
  const duplicated = [...originalNames].filter((orig) => faNamesAfterLoad.has(orig));
  assert.deepEqual(
    duplicated,
    [],
    `Original pre-rename coach names must NOT appear in FA pool: ${duplicated.join(', ')}`
  );

  // Also test scoutRealCoaches multiple times
  let scouted = career;
  for (let i = 0; i < 5; i++) {
    scouted = scoutRealCoaches(scouted).nextCareer;
  }
  const faNamesAfterScout = new Set((scouted.faCoaches ?? []).map((c) => c.name));
  const dupAfterScout = [...originalNames].filter((orig) => faNamesAfterScout.has(orig));
  assert.deepEqual(
    dupAfterScout,
    [],
    `Scouting additional coaches must NOT resurrect renamed original coaches: ${dupAfterScout.join(', ')}`
  );

  // Also test offseason coach market
  processCoachMarketOffseasonInPlace(scouted, new SeededRng(202791), [...TEAM_IDS].reverse());
  const faNamesAfterOffseason = new Set((scouted.faCoaches ?? []).map((c) => c.name));
  const dupAfterOffseason = [...originalNames].filter((orig) => faNamesAfterOffseason.has(orig));
  assert.deepEqual(
    dupAfterOffseason,
    [],
    `Offseason coach market must NOT resurrect renamed original coaches: ${dupAfterOffseason.join(', ')}`
  );
});

runTest('In-Game Editor coach rename prevents FA backfill duplication', () => {
  const career = createNewCareer({ teamId: 'KT', gmName: '인게임테스터', seed: 202792, skipPreGameEditor: true });
  const park = career.coaches.KT.find((c) => c.name === '박경서');
  assert.ok(park, 'KT should initially have 박경서');

  const edited = applyCoachEditToCareer(
    career,
    park.id,
    { teamId: 'KT', name: '박경수', ability: park.ability },
    'INGAME'
  ).nextCareer;

  ensureBenchCoachesInPlace(edited);
  purgeVirtualCoachesAndBackfillRealInPlace(edited);

  assert.ok(edited.coaches.KT.some((c) => c.name === '박경수'), 'Edited name 박경수 preserved');
  assert.ok(!(edited.faCoaches ?? []).some((c) => c.name === '박경서'), 'Original 박경서 must not appear in FA');
});

runTest('Existing legacy save with already-spawned FA duplicates is auto-cleaned on load', () => {
  const legacy = createNewCareer({ teamId: 'LG', gmName: '기존세이브', seed: 202793, skipPreGameEditor: true });

  // Simulate legacy pregame-edited save BEFORE this fix:
  // - coaches renamed in place, NO originalSeedName, NO editorOriginals
  // - duplicate clones already injected into faCoaches!
  for (const tid of TEAM_IDS) {
    for (const c of legacy.coaches[tid] ?? []) {
      delete c.originalSeedName;
      if (SAMPLE_RENAMES[c.name]) {
        const origName = c.name;
        c.name = SAMPLE_RENAMES[origName];
        const seed = REAL_FA_COACH_SEEDS.find((s) => s.name === origName);
        if (seed) {
          const clone = toCoach(seed, 'FA', `fa-real-${seed.role}-${seed.name}`, false, false);
          delete clone.originalSeedName;
          legacy.faCoaches = [...(legacy.faCoaches ?? []), clone];
        }
      }
    }
  }
  for (const fc of legacy.faCoaches ?? []) {
    delete fc.originalSeedName;
  }

  // Confirm duplicates exist before migration
  assert.ok((legacy.faCoaches ?? []).some((c) => c.name === '박경서'));
  assert.ok((legacy.faCoaches ?? []).some((c) => c.name === '김종후'));
  assert.ok((legacy.faCoaches ?? []).some((c) => c.name === '임재훈'));
  assert.ok((legacy.faCoaches ?? []).some((c) => c.name === '추승욱'));

  // Run load-time coach sanitization
  ensureBenchCoachesInPlace(legacy);

  // All 4 duplicates in FA must be auto-cleaned, while edited team coaches stay intact!
  for (const [origName, editedName] of Object.entries(SAMPLE_RENAMES)) {
    assert.ok(
      !(legacy.faCoaches ?? []).some((c) => c.name === origName),
      `Legacy duplicate FA coach ${origName} must be cleaned on load`
    );
    const stillOnTeam = TEAM_IDS.some((tid) => (legacy.coaches[tid] ?? []).some((c) => c.name === editedName));
    assert.ok(stillOnTeam, `Edited team coach ${editedName} must remain intact`);
  }
});

console.log('\n🎉 ALL COACH EDITOR NO-DUPLICATE-FA TESTS PASSED!');
