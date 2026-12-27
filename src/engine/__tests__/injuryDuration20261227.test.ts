/** 부상 종류별 결장 기간과 집중 재활 단축 한도 */
import assert from 'node:assert/strict';
import { INJURY_CATALOG, pickInjuryKind } from '../../data/injuryCatalog';
import { createNewCareer } from '../../data/newGameTemplate';
import type { InjurySeverity } from '../../types/kbo';
import { decideMedicalReturn, getIntensiveRehabCutDays } from '../deepFranchise';
import { inferInjuryBodyPart } from '../injuryRehabEngine';
import { simulateNextRegularSeries } from '../simulator';

for (const role of ['타자', '투수'] as const) {
  for (const sev of ['경미', '보통', '장기'] as InjurySeverity[]) {
    const kinds = INJURY_CATALOG[role][sev];
    const seen = new Set(Array.from({ length: 60 }, (_, i) => pickInjuryKind(role, sev, i)));
    assert.equal(seen.size, kinds.length, '모든 부상 종류가 나올 수 있음');
    for (const k of kinds) {
      assert.ok(k.minDays < k.maxDays);
      assert.equal(inferInjuryBodyPart(k.description) === '근육 피로' ? k.bodyPart : inferInjuryBodyPart(k.description), k.bodyPart, k.description);
      if (/햄스트링|내복사근|염증/.test(k.description)) assert.ok(k.minDays >= 18, k.description);
      if (/파열|골절|인대|회전근/.test(k.description)) assert.ok(k.minDays >= 42, k.description);
    }
  }
}

// 실제 경기에서 발생한 부상도 표의 기간을 따름 (트레이닝코치 보정 0.88~1.06배)
let c = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 5, skipPreGameEditor: true });
c.phase = 'REGULAR_SEASON';
const all = [...Object.values(INJURY_CATALOG.타자), ...Object.values(INJURY_CATALOG.투수)].flat();
let checked = 0;
for (let i = 0; i < 12; i += 1) {
  c = simulateNextRegularSeries(c).nextCareer;
  for (const p of Object.values(c.players)) {
    if (!p.injury) continue;
    const ks = all.filter((k) => k.description === p.injury!.description);
    assert.ok(ks.length > 0, p.injury.description);
    assert.ok(ks.some((k) => p.injury!.daysTotal >= Math.floor(k.minDays * 0.88) && p.injury!.daysTotal <= Math.ceil(k.maxDays * 1.06)));
    assert.equal(p.injury.bodyPart, ks[0].bodyPart);
    checked += 1;
  }
}
assert.ok(checked > 0);

// 집중 재활: 28일 부상은 합계 8일까지만 줄고, 한도 뒤에는 비용도 쓰지 않음
let r = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 5, skipPreGameEditor: true });
r.finances.cashBalanceBillion = 100;
const p = Object.values(r.players).find((x) => x.teamId === 'LG' && x.rosterTier === '1군')!;
p.injury = {
  id: 'inj-t', playerId: p.id, playerName: p.name, teamId: 'LG', description: '햄스트링 염좌', severity: '보통',
  daysTotal: 28, daysRemaining: 28, occurredRound: 0, occurredDate: '2027-04-01',
};
for (const left of [23, 20]) {
  r = decideMedicalReturn(r, p.id, 'full').nextCareer;
  assert.equal(r.players[p.id].injury!.daysRemaining, left);
  r.players[p.id].injury!.lastIntensiveRehab = undefined; // 다음 날
}
assert.equal(getIntensiveRehabCutDays(r.players[p.id]), 0);
const cash = r.finances.cashBalanceBillion;
assert.throws(() => decideMedicalReturn(r, p.id, 'full'), /모두 사용/);
assert.equal(r.finances.cashBalanceBillion, cash);

console.log('injuryDuration20261227.test: ALL PASSED');
