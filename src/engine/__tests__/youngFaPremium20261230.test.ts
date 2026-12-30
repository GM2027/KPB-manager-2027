import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { evaluateFaGradeAndComp, getYoungFaPremium } from '../faCompetitionEngine';
import type { Player } from '../../types/kbo';

const career = createNewCareer({ teamId: 'LG', gmName: '젊은FA', seed: 202730, skipPreGameEditor: true });
const domestic = Object.values(career.players).filter((p) => p.category === '국내' && p.rosterTier === '1군');

function valueOf(base: Player, patch: Partial<Player>) {
  const p: Player = { ...structuredClone(base), serviceYears: 8, releasedAfter2026: undefined, ...patch };
  p.id = 'test-young-fa';
  career.players[p.id] = p;
  return evaluateFaGradeAndComp(career, p);
}

// 1. 가산은 20대에만 적용되고 어릴수록·기량과 성장폭이 클수록 커진다
assert.deepEqual(getYoungFaPremium({ age: 30, ability: 86, potential: 90 }), { annualMult: 1, eliteStrength: 0 });
const m = (age: number, ability: number, potential: number) => getYoungFaPremium({ age, ability, potential }).annualMult;
assert.ok(m(24, 82, 88) > m(28, 82, 88) && m(28, 82, 88) > m(29, 82, 88) && m(29, 82, 88) > 1);
assert.ok(m(25, 74, 87) > m(25, 74, 78));
assert.equal(m(22, 66, 90), 1, '1군 주전급이 아닌 유망주는 가산 없음');

// 2. 같은 기량이면 27세 외야수가 31세보다 비싸다
const of = domestic
  .filter((p) => p.role === '타자' && ['LF', 'RF', 'CF'].includes(p.position) && p.ability < 84)
  .sort((a, b) => evaluateFaGradeAndComp(career, b).estimatedWar - evaluateFaGradeAndComp(career, a).estimatedWar)[0];
const of27 = valueOf(of, { age: 27, ability: 82, potential: 87 });
const of31 = valueOf(of, { age: 31, ability: 82, potential: 82 });
assert.ok(of27.fairAavBillion > of31.fairAavBillion * 1.15, `27세 ${of27.fairAavBillion} > 31세 ${of31.fairAavBillion}`);

// 3. 20대 특급 마무리는 옛 상한(84억)을 넘고, 30대는 그대로다
const cl = domestic.filter((p) => p.pitchRole === '마무리').sort((a, b) => b.ability - a.ability)[0];
const cl27 = valueOf(cl, { age: 27, ability: 86, potential: 90 });
const cl32 = valueOf(cl, { age: 32, ability: 86, potential: 86 });
assert.ok(cl27.fairTotalBillion >= 100 && cl27.fairTotalBillion <= 126, `27세 마무리 ${cl27.fairTotalBillion}`);
assert.ok(cl32.fairTotalBillion <= 84, `32세 마무리 ${cl32.fairTotalBillion}`);

// 4. 리그 최고 20대 타자는 다른 초특급(320억)보다 비싸고 상한 431억 안에 있다
const star = domestic.filter((p) => p.role === '타자' && p.age <= 27).sort((a, b) => b.ability - a.ability)[0];
const starVal = valueOf(star, { age: 27 });
assert.equal(starVal.isMegaFranchise, true);
assert.ok(starVal.fairTotalBillion > 350 && starVal.fairTotalBillion <= 431.3, `20대 최고 타자 ${starVal.fairTotalBillion}`);

// 5. 방출 선수에게는 가산하지 않는다
const rel = valueOf(cl, { age: 27, ability: 80, potential: 86, releasedAfter2026: true });
const relOld = valueOf(cl, { age: 30, ability: 80, potential: 86, releasedAfter2026: true });
assert.ok(rel.fairAavBillion <= relOld.fairAavBillion * 1.06);

console.log(`youngFaPremium20261230 passed (외야 ${of27.fairYears}년 ${of27.fairTotalBillion} / ${of31.fairYears}년 ${of31.fairTotalBillion}, 마무리 ${cl27.fairTotalBillion} / ${cl32.fairTotalBillion}, 최고 타자 ${starVal.fairTotalBillion})`);
