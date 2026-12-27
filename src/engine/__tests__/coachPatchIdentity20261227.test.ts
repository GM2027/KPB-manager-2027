/** 로스터 패치 코치 이름: 자리가 아닌 사람 기준 적용(중복 방지) + 나만의 구단(창단) 모드 반영 */
import assert from 'node:assert/strict';
import { ensureBenchCoachesInPlace, resolveOriginalCoachSeedName } from '../../data/coachesData';
import { hasOwnClubSeasonRecord, STANDARD_TEAM_IDS } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import { createEmptyPreGameEditorStore } from '../../storage/editorStorage';
import { clearActiveRosterPatch, saveActiveRosterPatch } from '../../storage/rosterPatchStorage';
import { CareerSave, ExpansionClubProfile } from '../../types/kbo';
import { createExpansionCareer, evaluateExpansionApproval } from '../expansionEngine';
import { checkAndAutoRunNationalTeamEvents, fireAndReplaceClubManager } from '../franchiseSystems';
import { SeededRng } from '../rng';
import { getCurrentCareerDate } from '../salaryCapEngine';
import { applyRosterPatchToCareerInPlace, RosterPatchCoachEntry, RosterPatchPackage } from '../rosterPatchEngine';

const fresh = () => createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 1227, skipPreGameEditor: true });
const everyone = (c: CareerSave) => [...Object.values(c.coaches).flat(), ...(c.faCoaches ?? [])];
const base = fresh();

const pkg = (coaches: RosterPatchCoachEntry[]): RosterPatchPackage =>
  ({
    meta: { id: 't', name: '코치 시험 패치', version: '1', installedAt: '2026-12-27', coachEntryCount: coaches.length },
    teams: {},
    clubLogos: {},
    players: [],
    overseasPlayers: [],
    coaches,
    portraits: {},
    portraitAliases: {},
    stadiumImages: {},
    inaugurationImages: {},
    awardIcons: {},
    brandingRules: [],
  }) as unknown as RosterPatchPackage;

// 모든 코치에게 '새-원래이름'을 붙이는 패치
const full = pkg([
  ...STANDARD_TEAM_IDS.flatMap((t) =>
    base.coaches[t].map((c) => ({ id: c.id, teamId: t, role: c.role, matchName: c.name, name: `새-${c.name}` }))
  ),
  ...base.faCoaches!.map((c) => ({
    id: c.id,
    teamId: 'FA' as const,
    role: c.role,
    matchName: c.name,
    name: `새-${c.name}`,
  })),
]);

const assertOnePersonOneName = (c: CareerSave, label: string) => {
  const list = everyone(c);
  assert.equal(new Set(list.map((x) => x.name)).size, list.length, `${label}: 같은 이름의 코치 없음`);
  const seeds = list.map((x) => resolveOriginalCoachSeedName(x, c));
  assert.equal(new Set(seeds).size, list.length, `${label}: 같은 사람이 두 명 없음`);
  list.forEach((x, i) => assert.equal(x.name, `새-${seeds[i]}`, `${label}: 본인 이름`));
};

// 1) 감독 교체 뒤 적용·다시 적용해도 한 사람은 한 명
for (const patchedFirst of [true, false]) {
  const c = fresh();
  if (patchedFirst) applyRosterPatchToCareerInPlace(c, full);
  c.phase = 'OFFSEASON';
  for (const t of ['한화', 'KIA', '롯데'] as const) fireAndReplaceClubManager(c, t, '시험', '2027-11-20', 9, 0.4, true);
  for (let i = 0; i < 2; i++) {
    applyRosterPatchToCareerInPlace(c, full);
    ensureBenchCoachesInPlace(c);
    assertOnePersonOneName(c, `감독 교체 뒤 ${i + 1}번째 적용 (사전 적용 ${patchedFirst})`);
  }
  assert.equal(everyone(c).length, everyone(base).length, '코치가 늘거나 사라지지 않음');
}

// 2) 예전 방식으로 이미 이름이 잘못 붙은 세이브도 다시 적용하면 바로잡힘
{
  const c = fresh();
  applyRosterPatchToCareerInPlace(c, full);
  c.coaches.KIA[0].name = c.coaches.롯데[0].name;
  applyRosterPatchToCareerInPlace(c, full);
  assertOnePersonOneName(c, '잘못 붙은 이름 복구');
}

// 3) 구단+보직만 적은 패치: 같은 이름이 이미 있으면 맞바꿔 2명이 되지 않음
{
  const c = fresh();
  const newName = c.faCoaches!.find((x) => x.role === '감독')!.name;
  const oldName = c.coaches.LG[0].name;
  const slot = pkg([{ teamId: 'LG', role: '감독', name: newName }]);
  for (let i = 0; i < 2; i++) applyRosterPatchToCareerInPlace(c, slot);
  assert.equal(c.coaches.LG[0].name, newName);
  for (const n of [newName, oldName]) assert.equal(everyone(c).filter((x) => x.name === n).length, 1, `${n} 1명`);
}

// 4) 창단 모드: 로스터 패치 + 에디터 코치 수정 반영, 새 구단 정보는 그대로
const profile: ExpansionClubProfile = {
  franchiseId: 'KBO-EXP-COACH',
  teamId: '신생',
  foundedYear: 2027,
  name: '제주 돌핀스',
  englishName: 'JEJU DOLPHINS',
  shortName: '제주',
  regionId: '제주',
  cityLabel: '제주특별자치도',
  parentCompanyName: '탐라홀딩스',
  parentCompanyTier: '대기업',
  primaryColor: '#00A896',
  secondaryColor: '#023047',
  accentColor: '#FFD166',
  stadiumName: '제주 신구장',
  stadiumCapacity: 20000,
  stadiumDimensions: { leftM: 99, centerM: 122, rightM: 99, fenceHeightM: 3.2, isDome: false },
  clubGoal: '가을야구 조기 진출',
  gmName: '제주단장',
  assets: {},
  identityHistory: [],
};
const approval = evaluateExpansionApproval(profile, {
  corporateCapitalBillion: 100,
  hasOperatingPlan: true,
  hasTrainingFacility: true,
  foundingFundCommittedBillion: 500,
});
const g = globalThis as unknown as { window?: unknown };
const prevWindow = g.window;
const prevLs = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const samplePlayer = Object.values(base.players).find((p) => p.teamId === 'LG')!;
const hitCoach = base.coaches.두산.find((x) => x.role === '타격코치')!;
const store = JSON.stringify({
  ...createEmptyPreGameEditorStore(),
  coachPatches: { [hitCoach.id]: { teamId: '두산', name: '에디터코치', ability: 77 } },
  playerPatches: { [samplePlayer.id]: { ...samplePlayer, name: '수정확인용' } },
});
await saveActiveRosterPatch({ ...full, teams: { 신생: { name: '덮어쓰기 금지' } } });
const ls = { getItem: () => store, setItem: () => {}, removeItem: () => {}, length: 0, key: () => null };
g.window = { localStorage: ls };
Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true, writable: true });
const exp = createExpansionCareer(profile, approval, { seed: 129002 });
g.window = prevWindow;
if (prevLs) Object.defineProperty(globalThis, 'localStorage', prevLs);
await clearActiveRosterPatch();

assert.equal(exp.coaches.LG[0].name, `새-${base.coaches.LG[0].name}`, '창단 모드에 로스터 패치 코치 이름 반영');
assert.ok(exp.faCoaches!.every((x) => x.name.startsWith('새-')), '선임할 FA 코치도 반영');
assert.equal(exp.coaches.두산.find((x) => x.role === '타격코치')!.name, '에디터코치', '에디터 코치 수정이 우선');
assert.notEqual(exp.players[samplePlayer.id].name, '수정확인용', '에디터의 선수 직접 수정은 기존처럼 제외');
assert.notEqual(exp.customTeamNames?.신생?.name, '덮어쓰기 금지', '패치가 창단 구단 이름을 덮어쓰지 않음');
assert.equal(exp.coaches.신생.length, 0);

// 5) 창단 모드 기록: 다른 구단의 취임 기록·2026 성적이 우리 구단 것으로 보이지 않음
assert.ok(exp.transactionLogs.every((t) => t.teamId === '신생'));
assert.ok(exp.transactionLogs.some((t) => t.summary.includes('제주 돌핀스')));
assert.equal(hasOwnClubSeasonRecord(exp, 2026), false);
assert.equal(hasOwnClubSeasonRecord(exp, 2027), true);
assert.equal(hasOwnClubSeasonRecord(base, 2026), true);

// 창단 준비 중에는 개막일이 아니라 실제 준비 날짜를 표시
assert.equal(getCurrentCareerDate(exp).isoDate, '2027-01-15');
assert.notEqual(getCurrentCareerDate(exp).phaseLabel, '정규시즌');

// 6) 창단 모드 140경기 종료 시점에도 국제대회가 자동으로 열림 (일반 모드는 144경기 그대로)
exp.gamesPlayed = 139;
assert.equal(checkAndAutoRunNationalTeamEvents(exp, new SeededRng(1)).length, 0);
exp.gamesPlayed = 140;
assert.equal(checkAndAutoRunNationalTeamEvents(exp, new SeededRng(1)).length, 1);
base.gamesPlayed = 140;
assert.equal(checkAndAutoRunNationalTeamEvents(base, new SeededRng(1)).length, 0);

console.log('coachPatchIdentity20261227.test: ALL PASSED');
