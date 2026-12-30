/** 계약이 끝난 우리 구단 코치는 0년인 채 남지 않고 FA로 나간다 */
import assert from 'node:assert/strict';
import { COACH_ROLES } from '../../data/coachesData';
import { createNewCareer } from '../../data/newGameTemplate';
import type { CareerSave } from '../../types/kbo';
import { announceExpiringCoachesInPlace, getCoachContractDemand, renewCoachContract } from '../coachMarketEngine';
import { getOffseason8StepReadiness } from '../leagueLifeEngine';
import { migrateAndValidateCareerSave } from '../salaryCapEngine';
import { advanceToNextSeason, hireFaCoach, openRolledOverRegularSeason } from '../transactions';

const base = createNewCareer({ teamId: 'LG', gmName: '코치', seed: 1231, skipPreGameEditor: true });
base.phase = 'OFFSEASON';
const by = (c: CareerSave, role: string) => c.coaches.LG.find((x) => x.role === role);
for (const c of base.coaches.LG) c.contractYears = 3;
for (const role of ['감독', '투수코치', '타격코치', '수비코치']) by(base, role)!.contractYears = 1;
const gone = ['감독', '투수코치', '수비코치'].map((r) => by(base, r)!);
const hitting = by(base, '타격코치')!;

// 시즌 종료 안내
const told = structuredClone(base);
announceExpiringCoachesInPlace(told, '2027-10-05');
announceExpiringCoachesInPlace(told, '2027-10-05');
const notice = (told.newsFeed ?? []).filter((n) => n.headline.startsWith('[코치 계약]'));
assert.equal(notice.length, 1);
for (const c of gone) assert.ok(notice[0].body.includes(c.name));

// 마지막 해에 재계약하면 남고, 안 하면 FA
const renewed = renewCoachContract(base, hitting.id, getCoachContractDemand(hitting, '재계약')).nextCareer;
const off = advanceToNextSeason(renewed, { enterOffseasonFirst: true }).nextCareer;
assert.ok(off.coaches.LG.every((c) => c.contractYears >= 1), '잔여 0년 코치가 남지 않음');
assert.equal(by(off, '타격코치')!.name, hitting.name);
for (const c of gone) {
  assert.equal(by(off, c.role), undefined, `${c.role} 공석`);
  const fa = off.faCoaches!.filter((x) => x.name === c.name);
  assert.equal(fa.length, 1);
  assert.ok(fa[0].contractYears >= 1 && fa[0].teamId === 'FA');
  assert.ok(off.coachMoves!.some((m) => m.coachName === c.name && m.kind === '계약 종료' && m.season === off.season));
}
assert.ok(off.newsFeed!.some((n) => n.headline.startsWith('[코치 계약 만료]')));
assert.ok(getOffseason8StepReadiness(off).blockingReasons.some((r) => r.includes('감독을 선임')), '감독은 직접 선임해야 개막 가능');

// 떠난 감독을 다시 영입하고 개막하면 나머지 공석은 자동 충원
const mgr = off.faCoaches!.find((x) => x.name === gone[0].name)!;
const hired = hireFaCoach(off, mgr.id, { years: 2, annualSalaryBillion: 3, signingBonusBillion: 1 }).nextCareer;
const opened = openRolledOverRegularSeason(hired).nextCareer;
assert.equal(by(opened, '감독')!.name, gone[0].name);
assert.deepEqual(opened.coaches.LG.map((c) => c.role), [...COACH_ROLES], '보직이 하나씩 순서대로 채워짐');
assert.ok(opened.coaches.LG.every((c) => c.contractYears >= 1 && c.teamId === 'LG'));
const everyone = Object.values(opened.coaches).flatMap((s) => (s ?? []).map((c) => c.name));
assert.equal(new Set(everyone).size, everyone.length, '같은 코치가 두 구단에 없음');
assert.ok(!opened.faCoaches!.some((c) => everyone.includes(c.name)));

// 예전 저장: 0년으로 남아 있던 코치
const old = structuredClone(off);
by(old, '수석코치')!.contractYears = 0;
const fixed = migrateAndValidateCareerSave(old).career;
assert.equal(by(fixed, '수석코치'), undefined);
assert.ok(fixed.faCoaches!.some((c) => c.name === by(old, '수석코치')!.name));
const mid = structuredClone(opened);
by(mid, '감독')!.contractYears = 0;
assert.equal(by(migrateAndValidateCareerSave(mid).career, '감독')!.contractYears, 1, '시즌 중에는 보직 공백 없이 1년 연장');
assert.equal(migrateAndValidateCareerSave(opened).career.coaches.LG.length, opened.coaches.LG.length);

// 오프시즌을 거치지 않는 전환은 1년 연장
const direct = advanceToNextSeason(base).nextCareer;
assert.ok(direct.coaches.LG.length === base.coaches.LG.length && direct.coaches.LG.every((c) => c.contractYears >= 1));
assert.equal(by(direct, '감독')!.name, gone[0].name);
console.log('coachContractExpiry20261230: ALL PASSED');
