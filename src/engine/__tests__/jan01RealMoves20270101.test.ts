/** 2027-01-01 기준 실제 이적·재계약(가명): FA 잔류, 보상선수, 비FA 다년계약, 새 외국인, 은퇴 */
import assert from 'node:assert/strict';
import { TEAM_IDS } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import { REAL_2027_FOREIGN_ADDITIONS, buildReal2027ForeignPlayer } from '../../data/real2027ForeignRosters';
import { sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import type { CareerSave, TeamId } from '../../types/kbo';

const FA = '2026-KT-53';
const COMP = '2026-OB-37';
const EXT = '2026-NC-37';
const RETIRED = 'v15-0442';
const NEW_P = '2027-NC-SP2';
const OLD_P = 'vfor-2027-NC-SP1';
const KEYS = ['lineupOrder', 'benchOrder', 'rotationOrder', 'bullpenOrder'] as const;

function check(c: CareerSave, label: string) {
  const fa = c.players[FA];
  assert.deepEqual([fa.teamId, fa.contract.years, fa.contract.totalValue, fa.contract.endSeason], ['KT', 4, 20, 2030], label);
  assert.notEqual(fa.rosterTier, 'FA', label);
  const comp = c.players[COMP];
  assert.equal(comp.teamId, 'LG', label);
  assert.ok(['1군', '2군', '육성'].includes(comp.rosterTier), label);
  const ext = c.players[EXT].contract;
  assert.deepEqual([ext.annualSalary, ext.endSeason], [13, 2027], label + ' 당해 계약 유지');
  assert.deepEqual(
    [ext.pendingExtension?.startSeason, ext.pendingExtension?.endSeason, ext.pendingExtension?.totalValue],
    [2028, 2031, 60],
    label
  );
  assert.equal(c.players[RETIRED].rosterTier, '은퇴', label);
  assert.equal(c.players[NEW_P]?.contract.totalValue, 900_000, label);
  assert.equal(c.players[OLD_P], undefined, label);
  for (const tid of TEAM_IDS) {
    const ts = c.teams[tid];
    const all = KEYS.flatMap((k) => ts[k]);
    assert.equal(new Set(all).size, all.length, `${label} ${tid} 중복 편성`);
    assert.ok(all.every((id) => c.players[id]?.teamId === tid), `${label} ${tid} 타 구단·없는 선수 편성`);
    assert.equal(ts.lineupOrder.length, 9, `${label} ${tid} 주전`);
    assert.equal(ts.rotationOrder.length, 5, `${label} ${tid} 선발`);
    const mine = Object.values(c.players).filter((p) => p.teamId === tid);
    assert.equal(mine.filter((p) => p.category === '외국인' && ['1군', '2군'].includes(p.rosterTier)).length, 3, `${label} ${tid} 외국인`);
    const nums = mine.filter((p) => p.rosterTier === '1군').map((p) => p.uniformNumber);
    assert.equal(new Set(nums).size, nums.length, `${label} ${tid} 등번호 중복`);
  }
}

/** 이번 반영 이전 상태의 세이브 */
function toOld(c: CareerSave): CareerSave {
  const old = structuredClone(c);
  const drop = (id: string) => {
    for (const ts of Object.values(old.teams)) for (const k of KEYS) ts[k] = ts[k].filter((x) => x !== id);
  };
  const back = (id: string, team: TeamId, tier: '1군' | 'FA') => {
    const p = old.players[id];
    drop(id);
    p.teamId = team;
    p.rosterTier = tier;
    p.careerTeamHistory = (p.careerTeamHistory ?? []).filter((h) => (h.fromSeason ?? 0) < 2027);
  };
  back(FA, 'KT', 'FA');
  old.players[FA].formerTeamId = 'KT';
  old.players[FA].contract = {
    status: 'FA', currency: 'KRW', years: 1, yearsRemaining: 0, annualSalary: 2.9, signingBonus: 0, totalValue: 2.9,
    startSeason: 2027, endSeason: 2027, isFAEligible: true, faGrade: 'A', note: '2027 FA 승인 A등급 (계약 미확정 · FA 협상 대기)',
  };
  back(COMP, '두산', '1군');
  old.teams.두산.benchOrder.push(COMP);
  old.players[EXT].contract.pendingExtension = undefined;
  back(RETIRED, 'KIA', 'FA');
  const virtual = buildReal2027ForeignPlayer(
    { ...REAL_2027_FOREIGN_ADDITIONS.find((s) => s.id === NEW_P)!, id: OLD_P, name: '가상 투수', isVirtual: true },
    old.players
  );
  virtual.rosterTier = '1군';
  delete old.players[NEW_P];
  old.players[OLD_P] = virtual;
  for (const k of KEYS) old.teams.NC[k] = old.teams.NC[k].map((id) => (id === NEW_P ? OLD_P : id));
  return old;
}

const fresh = createNewCareer({ teamId: '한화', gmName: '새해확인', seed: 270101, skipPreGameEditor: true });
check(fresh, '새 게임');

// 개막 전 세이브: 제3구단·LG(받는 구단)·두산(내주는 구단)·NC(외국인 교체)
for (const teamId of ['한화', 'LG', '두산', 'NC'] as const) {
  const old = toOld(createNewCareer({ teamId, gmName: '구세이브', seed: 270102, skipPreGameEditor: true }));
  const lg = JSON.stringify(KEYS.map((k) => old.teams.LG[k]));
  const slot = old.teams.NC.rotationOrder.indexOf(OLD_P);
  assert.ok(slot >= 0);
  sanitizeCareerOvrPotInPlace(old);
  check(old, `개막 전 세이브 ${teamId}`);
  assert.equal(old.teams.NC.rotationOrder.indexOf(NEW_P), slot, '가상 투수의 선발 순서 유지');
  if (teamId === 'LG') {
    assert.notEqual(old.players[COMP].rosterTier, '1군', '사용자 구단에는 1군 밖으로 합류');
    assert.equal(JSON.stringify(KEYS.map((k) => old.teams.LG[k])), lg, '사용자 구단 편성은 그대로');
  }
  assert.equal(old.players[NEW_P].permanentId, fresh.players[NEW_P].permanentId, '새 게임과 같은 고유 번호');
  const count = Object.keys(old.players).length;
  sanitizeCareerOvrPotInPlace(old);
  assert.equal(Object.keys(old.players).length, count);
  check(old, `다시 불러오기 ${teamId}`);
}

// 개막 후 세이브는 그대로
const started = toOld(fresh);
started.gamesPlayed = 10;
sanitizeCareerOvrPotInPlace(started);
assert.equal(started.players[COMP].teamId, '두산');
assert.equal(started.players[FA].rosterTier, 'FA');
assert.equal(started.players[EXT].contract.pendingExtension, undefined);
assert.ok(started.players[OLD_P] && !started.players[NEW_P]);

// 에디터로 고친 선수, 게임 안에서 계약·이적한 선수는 그대로
const edited = toOld(fresh);
edited.editorOriginals = {
  players: { [COMP]: structuredClone(edited.players[COMP]), [OLD_P]: structuredClone(edited.players[OLD_P]) },
} as never;
Object.assign(edited.players[FA], { teamId: '한화', rosterTier: '2군' });
edited.players[EXT].contract.endSeason = 2029;
sanitizeCareerOvrPotInPlace(edited);
assert.equal(edited.players[COMP].teamId, '두산');
assert.ok(edited.players[OLD_P] && !edited.players[NEW_P]);
assert.equal(edited.players[FA].teamId, '한화');
assert.equal(edited.players[EXT].contract.pendingExtension, undefined);

const tradedBack = toOld(fresh);
tradedBack.players[COMP].careerTeamHistory!.push({ teamLabel: '두산', teamId: '두산', league: 'KBO', fromSeason: 2027 });
sanitizeCareerOvrPotInPlace(tradedBack);
assert.equal(tradedBack.players[COMP].teamId, '두산', '게임 안에서 되돌려 보낸 선수는 유지');

console.log('jan01RealMoves20270101 PASSED');
