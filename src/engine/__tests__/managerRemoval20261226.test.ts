/** 삭제한 무소속 감독 후보가 새 게임·기존 저장에 나오지 않는지 확인 */
import assert from 'node:assert/strict';
import { purgeVirtualCoachesAndBackfillRealInPlace, toCoach } from '../../data/coachesData';
import { createNewCareer } from '../../data/newGameTemplate';

function run() {
  // FA 감독 제외: 새 게임·기존 세이브(FA / 고용 중)
  const REMOVED = '김종군';
  const all = (x: typeof career) => [...Object.values(x.coaches).flat(), ...(x.faCoaches ?? [])];
  const career = createNewCareer({ teamId: 'LG', gmName: '감독제외', seed: 1226 });
  assert.ok(!all(career).some((c) => c.name === REMOVED));
  const seed = {
    role: '감독' as const, name: REMOVED, ability: 77, contractYears: 2, annualSalaryBillion: 2.5, signingBonusBillion: 0.5, careerNote: 'FA',
  };
  const old = structuredClone(career);
  old.faCoaches!.push(toCoach(seed, 'FA', `fa-감독-10-${REMOVED}`, false, false));
  const mgrIdx = old.coaches.LG.findIndex((c) => c.role === '감독');
  old.coaches.LG[mgrIdx] = toCoach(seed, 'LG', `fa-감독-10-${REMOVED}`, true, false);
  purgeVirtualCoachesAndBackfillRealInPlace(old);
  assert.ok(!all(old).some((c) => c.name === REMOVED), '기존 세이브에서도 제거');
  assert.equal(old.coaches.LG.filter((c) => c.role === '감독').length, 1, '고용 중이던 구단은 다른 감독으로 교체');

  console.log('managerRemoval20261226.test.ts PASSED');
}

run();
