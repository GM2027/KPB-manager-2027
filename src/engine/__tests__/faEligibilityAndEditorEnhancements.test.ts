import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { ensureBenchCoachesInPlace } from '../../data/coachesData';
import { sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import { computeFaQualification } from '../deepFranchise';
import {
  applyCoachEditToCareer,
  mergePreGameRetiredNumberAction,
  undoLastEditorChangeInCareer,
} from '../editorEngine';
import { createEmptyPreGameEditorStore } from '../../storage/editorStorage';
import { applyRosterPatchToCareerInPlace, type RosterPatchPackage } from '../rosterPatchEngine';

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
// 1. 2027~2030 조기 FA 방지 — 실존 KBO FA 등록 연차 검증 및 v60 마이그레이션
// ============================================================================
runTest('Accurate 2027~2030 FA serviceYears for 한동휘, 곽범, 나균완, 김영균, 고우식, 안우준, 소형진, 김도용, 손주용', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: 'FA검증', seed: 202788, skipPreGameEditor: true });

  const findByName = (name: string) => {
    const p = Object.values(career.players).find((x) => x.name === name);
    assert.ok(p, `Player ${name} must exist`);
    return p;
  };

  // 고우석(고우식): 2026 하반기 복귀 → KBO 4정규시즌 규정 (2030 시즌 종료 후 FA → 2027 개막 시 serviceYears = 4)
  const go = findByName('고우식');
  assert.equal(go.serviceYears, 4, `고우식 serviceYears expected 4, got ${go.serviceYears}`);
  assert.equal(computeFaQualification(career, go).isFaEligible, false, '고우식 must NOT be FA eligible in 2027');

  // 곽빈(곽범): 2029 시즌 종료 후 FA → 2027 개막 시 serviceYears = 5
  const kwak = findByName('곽범');
  assert.equal(kwak.serviceYears, 5, `곽범 serviceYears expected 5, got ${kwak.serviceYears}`);
  assert.equal(computeFaQualification(career, kwak).isFaEligible, false, '곽범 must NOT be FA eligible in 2027');

  // 한동희(한동휘): 2024~2025 상무 군복무 → 2029 시즌 종료 후 FA → 2027 개막 시 serviceYears = 5
  const han = findByName('한동휘');
  assert.equal(han.serviceYears, 5, `한동휘 serviceYears expected 5, got ${han.serviceYears}`);
  assert.equal(computeFaQualification(career, han).isFaEligible, false, '한동휘 must NOT be FA eligible in 2027');

  // 김영규(김영균): 2026 부상 → 2028 시즌 종료 후 FA → 2027 개막 시 serviceYears = 6
  const kimYg = findByName('김영균');
  assert.equal(kimYg.serviceYears, 6, `김영균 serviceYears expected 6, got ${kimYg.serviceYears}`);

  // 나균안(나균완): 2028 시즌 종료 후 FA → 2027 개막 시 serviceYears = 6
  const na = findByName('나균완');
  assert.equal(na.serviceYears, 6, `나균완 serviceYears expected 6, got ${na.serviceYears}`);

  // 기타 주요 선수 조기 FA 방지 확인
  assert.equal(findByName('안우준').serviceYears, 6, '안우준 should enter 2027 with 6 serviceYears');
  assert.equal(findByName('소형진').serviceYears, 5, '소형진 should enter 2027 with 5 serviceYears');
  assert.equal(findByName('김도용').serviceYears, 4, '김도용 should enter 2027 with 4 serviceYears');
  assert.equal(findByName('손주용').serviceYears, 3, '손주용 should enter 2027 with 3 serviceYears');
});

runTest('v60 migration fixes inflated serviceYears in legacy v59 saves while preserving editor-modified players', () => {
  const legacy = createNewCareer({ teamId: 'LG', gmName: '마이그레이션', seed: 202789, skipPreGameEditor: true });
  legacy.databaseVersion = 'v59_2027_samsung_bryan_mata';

  const go = Object.values(legacy.players).find((p) => p.name === '고우식')!;
  const kwak = Object.values(legacy.players).find((p) => p.name === '곽범')!;
  const han = Object.values(legacy.players).find((p) => p.name === '한동휘')!;
  go.serviceYears = 8;
  go.registrationDays = 1180;
  kwak.serviceYears = 7;
  kwak.registrationDays = 1035;
  han.serviceYears = 7;
  han.registrationDays = 1035;
  // Mark han as editor-modified -> must be preserved!
  legacy.editorOriginals = { players: { [han.id]: structuredClone(han) } };

  sanitizeCareerOvrPotInPlace(legacy);

  assert.ok(
    legacy.databaseVersion === 'v60_2027_accurate_fa_service_years' ||
      legacy.databaseVersion === 'v61_2027_dec24_real_contracts'
  );
  assert.equal(go.serviceYears, 4, 'v60 fixes 고우식 8 -> 4');
  assert.equal(kwak.serviceYears, 5, 'v60 fixes 곽범 7 -> 5');
  assert.equal(han.serviceYears, 7, 'v60 preserves editor-modified player serviceYears');
});

// ============================================================================
// 2. FA 감독·코치 에디터 (PREGAME + INGAME) & 로스터 패치 코치 중복 0건
// ============================================================================
runTest('FA Coach editing in PREGAME & INGAME Editor works without creating duplicate FA coaches', () => {
  const base = createNewCareer({ teamId: 'LG', gmName: 'FA코치에디터', seed: 202790, skipPreGameEditor: true });
  const targetFa = (base.faCoaches ?? [])[0];
  assert.ok(targetFa, 'FA coaches pool must be populated');
  const origFaName = targetFa.name;
  const editedFaName = `${origFaName}실명`;

  // 1) PREGAME edit of FA coach
  const store = createEmptyPreGameEditorStore();
  store.coachPatches = {
    [targetFa.id]: {
      teamId: 'FA',
      name: editedFaName,
      ability: 88,
      tacticalRating: 87,
      developmentRating: 86,
    },
  };
  const preCareer = createNewCareer({
    teamId: 'LG',
    gmName: 'FA코치에디터',
    seed: 202790,
    skipPreGameEditor: false,
    preGameEditorStoreOverride: store,
  });
  ensureBenchCoachesInPlace(preCareer);

  const updatedFa = (preCareer.faCoaches ?? []).find((c) => c.id === targetFa.id);
  assert.ok(updatedFa, 'Edited FA coach must exist');
  assert.equal(updatedFa.name, editedFaName, 'Pregame FA coach rename applied');
  assert.equal(updatedFa.ability, 88, 'Pregame FA coach ability applied');
  assert.ok(
    !(preCareer.faCoaches ?? []).some((c) => c.name === origFaName),
    `Original FA coach name ${origFaName} must NOT duplicate after backfill`
  );

  // 2) INGAME edit + undo of FA coach
  const targetFa2 = (preCareer.faCoaches ?? []).find((c) => c.id !== targetFa.id)!;
  const origName2 = targetFa2.name;
  const inGameEdited = applyCoachEditToCareer(
    preCareer,
    targetFa2.id,
    { teamId: 'FA', name: `${origName2}수정`, ability: 90 },
    'INGAME'
  ).nextCareer;
  assert.equal(
    (inGameEdited.faCoaches ?? []).find((c) => c.id === targetFa2.id)?.name,
    `${origName2}수정`
  );
  const undone = undoLastEditorChangeInCareer(inGameEdited).nextCareer;
  assert.equal(
    (undone.faCoaches ?? []).find((c) => c.id === targetFa2.id)?.name,
    origName2,
    'Undo restores FA coach original name cleanly'
  );
});

runTest('Roster patch coach renaming never creates duplicate original coach in FA', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: '패치테스터', seed: 202791, skipPreGameEditor: true });
  const patch: RosterPatchPackage = {
    schemaVersion: 1,
    meta: {
      name: '코치 실명화 테스트 패치',
      version: '1.0',
      installedAt: new Date().toISOString(),
      fileSizeBytes: 512,
      teamOverrideCount: 0,
      playerEntryCount: 0,
      coachEntryCount: 3,
      logoCount: 0,
      portraitCount: 0,
      hasPreGameEditorPayload: false,
    },
    teams: {},
    players: [],
    coaches: [
      { teamId: 'KT', role: '주루코치', matchName: '박경서', name: '박경수' },
      { teamId: 'NC', role: '주루코치', matchName: '김종후', name: '김종호' },
      { teamId: '한화', role: '주루코치', matchName: '추승욱', name: '추승우' },
    ],
    clubLogos: {},
    portraits: {},
  };

  applyRosterPatchToCareerInPlace(career, patch);
  ensureBenchCoachesInPlace(career);

  assert.ok(career.coaches.KT.some((c) => c.name === '박경수'));
  assert.ok(career.coaches.NC.some((c) => c.name === '김종호'));
  assert.ok(career.coaches.한화.some((c) => c.name === '추승우'));
  assert.ok(!(career.faCoaches ?? []).some((c) => ['박경서', '김종후', '추승욱'].includes(c.name)));
});

// ============================================================================
// 3. 프리게임(시작 화면) 에디터 영구결번 수정·추가·해제 검증
// ============================================================================
runTest('Pregame Editor retired numbers EDIT/ADD/REMOVE apply cleanly to new careers', () => {
  const base = createNewCareer({ teamId: '한화', gmName: '영결테스터', seed: 202792, skipPreGameEditor: true });
  const hanwhaRet = (base.leagueHistory?.retiredNumbers ?? []).filter((r) => r.teamId === '한화');
  assert.ok(hanwhaRet.length >= 2, 'Hanwha must have retired numbers in baseline');
  const firstRet = hanwhaRet[0];
  const secondRet = hanwhaRet[1];

  let actions = mergePreGameRetiredNumberAction([], {
    kind: 'EDIT',
    teamId: '한화',
    number: firstRet.number,
    playerName: `${firstRet.playerName}실명`,
    careerSummary: '프리게임 에디터 수정 업적',
  });
  actions = mergePreGameRetiredNumberAction(actions, {
    kind: 'ADD',
    teamId: '한화',
    number: 99,
    playerName: '류현진',
    position: 'SP',
    retiredSeason: 2027,
    careerSummary: '프리게임 에디터 신규 영구결번',
  });
  actions = mergePreGameRetiredNumberAction(actions, {
    kind: 'REMOVE',
    teamId: '한화',
    number: secondRet.number,
  });

  const store = createEmptyPreGameEditorStore();
  store.retiredNumberActions = actions;

  const nextCareer = createNewCareer({
    teamId: '한화',
    gmName: '영결테스터',
    seed: 202792,
    skipPreGameEditor: false,
    preGameEditorStoreOverride: store,
  });

  const list = (nextCareer.leagueHistory?.retiredNumbers ?? []).filter((r) => r.teamId === '한화');
  const editedRec = list.find((r) => r.number === firstRet.number);
  assert.equal(editedRec?.playerName, `${firstRet.playerName}실명`, 'Edited retired legend name applied');
  assert.equal(editedRec?.careerSummary, '프리게임 에디터 수정 업적', 'Edited retired summary applied');

  const addedRec = list.find((r) => r.number === 99);
  assert.equal(addedRec?.playerName, '류현진', 'Added retired number applied');

  assert.equal(
    list.some((r) => r.number === secondRet.number),
    false,
    'Removed retired number excluded in new career'
  );
});

console.log('\n🎉 ALL FA ELIGIBILITY & EDITOR ENHANCEMENT TESTS PASSED!');
