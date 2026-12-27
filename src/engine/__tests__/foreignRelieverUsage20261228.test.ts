/** 사용자 구단 외국인 구원투수: 능력치에 맞는 보직·순번, 단장 지정 보직 존중 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { CareerSave, Player } from '../../types/kbo';
import { assignTeamBullpenRolesInPlace, setTeamBullpenPitcherRole } from '../pitchingUsageEngine';
import { getForeignScoutMarket, signForeignCandidate } from '../transactions';

const sign = (ability: number, prep?: (c: CareerSave) => CareerSave): { c: CareerSave; p: Player } => {
  let c = createNewCareer({ teamId: '두산', gmName: '테스터', seed: 5, skipPreGameEditor: true });
  c.finances.cashBalanceBillion = 300;
  assignTeamBullpenRolesInPlace(c, '두산');
  if (prep) c = prep(c);
  const old = Object.values(c.players).find((p) => p.teamId === '두산' && p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군')!;
  const base = getForeignScoutMarket(c).find((x) => 'isVirtual' in x && x.category === '외국인' && x.role === '투수')!;
  const cand = { ...structuredClone(base), id: 'test-rp', name: '시험투수', position: 'RP', ability, potential: ability + 2 } as typeof base;
  c.virtualForeignMarket!.unshift(cand as never);
  const next = signForeignCandidate(c, cand, old.id).nextCareer;
  return { c: next, p: Object.values(next.players).find((q) => q.name === '시험투수')! };
};
const pen = (c: CareerSave) => c.teams['두산'].bullpenOrder.map((id) => c.players[id]);
const isKey = (p: Player) => p.pitchRole === '필승조' || p.pitchRole === '셋업맨';

// 뛰어난 구원투수: 필승조 이상, 보직 중복 없음
const strong = sign(85);
assert.ok(isKey(strong.p), `보직 ${strong.p.pitchRole}`);
assert.equal(pen(strong.c).filter((p) => p.pitchRole === '마무리').length, 1);
assert.equal(new Set(strong.c.teams['두산'].bullpenOrder).size, strong.c.teams['두산'].bullpenOrder.length);

// 여러 번 실행해도 보직이 오가지 않음
const before = pen(strong.c).map((p) => p.id + p.pitchRole).join();
assignTeamBullpenRolesInPlace(strong.c, '두산');
assert.equal(pen(strong.c).map((p) => p.id + p.pitchRole).join(), before);

// 평범한 구원투수: 필승조를 밀어내지 않되, 능력치가 낮은 투수보다 앞 순번
const weak = sign(68);
assert.ok(!isKey(weak.p));
const at = pen(weak.c).findIndex((p) => p.id === weak.p.id);
assert.ok(pen(weak.c).slice(0, at).every((p) => p.ability >= weak.p.ability));

// 예전 저장 파일: 맨 끝 중간계투로 묶여 있어도 다음 배정 때 바로잡힘
const old = strong.c;
const t = old.teams['두산'];
const key = pen(old).filter((p) => isKey(p) && p.id !== strong.p.id);
strong.p.pitchRole = '중간계투';
t.bullpenOrder = [...t.bullpenOrder.filter((id) => id !== strong.p.id), strong.p.id];
key[0].pitchRole = '필승조';
key[0].ability = strong.p.ability - 5;
assignTeamBullpenRolesInPlace(old, '두산');
assert.ok(isKey(strong.p));

// 단장이 중간계투로 직접 지정하면 그대로 유지
const locked = setTeamBullpenPitcherRole(old, strong.p.id, '중간계투');
assignTeamBullpenRolesInPlace(locked, '두산');
assert.equal(locked.players[strong.p.id].pitchRole, '중간계투');

// 필승조·셋업맨을 단장이 모두 직접 지정했으면 밀어내지 않음
const allLocked = sign(85, (c) => {
  for (const p of pen(c)) if (isKey(p)) p.pitchRoleLockedByUser = true;
  return c;
});
assert.ok(!isKey(allLocked.p));

console.log('foreignRelieverUsage20261228.test: ALL PASSED');
