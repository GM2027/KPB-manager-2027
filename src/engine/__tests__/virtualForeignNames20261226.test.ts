/** 가상 외국인·아시아쿼터 이름 다양성·중복 방지 */
import assert from 'node:assert/strict';
import { generateVirtualForeignMarket } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  AMERICAN_NAME_POOL_B,
  collectUsedPlayerNames,
  isBlockedVirtualForeignName,
  normalizeForeignName,
  pickVirtualForeignName,
  VIRTUAL_FOREIGN_NAME_POOLS,
} from '../../data/virtualForeignNames';
import { dispatchOverseasScout } from '../franchiseSystems';
import { SeededRng } from '../rng';
import { VIRTUAL_ASIAN_FOREIGN_NAMES } from '../ulsanWhalesSeasonEngine';

// 1. 국적마다 조합이 700개 이상이고 목록 안에 중복이 없음
for (const [nat, { front, back }] of Object.entries(VIRTUAL_FOREIGN_NAME_POOLS)) {
  assert.equal(new Set(front).size, front.length, nat);
  assert.equal(new Set(back).size, back.length, nat);
  assert.ok(front.length * back.length >= 700, nat);
}

// 2. 막아 둔 이름과 이미 쓰이는 이름은 나오지 않음
for (const f of VIRTUAL_ASIAN_FOREIGN_NAMES) assert.ok(isBlockedVirtualForeignName(f.name), f.name);
for (const nat of Object.keys(VIRTUAL_FOREIGN_NAME_POOLS)) {
  const used = new Set<string>();
  const rng = new SeededRng(77);
  for (let i = 0; i < 300; i++) {
    const before = new Set(used);
    const name = pickVirtualForeignName(nat, rng, used);
    assert.ok(!before.has(normalizeForeignName(name)), name);
    assert.ok(!isBlockedVirtualForeignName(name), name);
    assert.equal(name.includes(' '), nat !== '대만', name);
  }
}

// 3. 스카우트 마켓: 같은 시드는 같은 결과, 시즌이 바뀌면 이름이 다양하게 바뀜, 국적과 이름이 맞음
assert.deepEqual(generateVirtualForeignMarket(2028, 5), generateVirtualForeignMarket(2028, 5));
const names = new Set<string>();
const asian = new Set<string>();
for (let s = 0; s < 40; s++) {
  const market = generateVirtualForeignMarket(2027 + s, 1000 + s * 37);
  assert.equal(market.length, 10);
  assert.equal(new Set(market.map((m) => m.name)).size, 10);
  for (const m of market) {
    names.add(m.name);
    if (m.category === '아시아쿼터') asian.add(m.name);
    const pools = [VIRTUAL_FOREIGN_NAME_POOLS[m.nationality as '미국'], ...(m.nationality === '미국' ? [AMERICAN_NAME_POOL_B] : [])];
    assert.ok(pools.some((pool) => pool.front.some((f) => m.name.startsWith(f)) && pool.back.some((b) => m.name.endsWith(b))), m.name);
  }
}
assert.ok(names.size >= 370, `서로 다른 이름 ${names.size}/400`);
assert.ok(asian.size >= 108, `아시아쿼터 ${asian.size}/120`);

// 4. 리그에 있는 선수 이름은 후보로 나오지 않음
const first = generateVirtualForeignMarket(2030, 9);
const again = generateVirtualForeignMarket(2030, 9, undefined, collectUsedPlayerNames(first));
assert.ok(again.every((m) => !first.some((f) => f.name === m.name)));

// 5. 해외 스카우트 파견
const career = createNewCareer({ teamId: 'LG', seed: 3, skipPreGameEditor: true });
career.phase = 'OFFSEASON';
for (const region of ['미국 AAA', '일본 NPB 2군', '중남미 윈터리그', '대만 CPBL', '호주 ABL', '멕시코 LMB', '베네수엘라 LVBP', '쿠바 CNS', '미국 독립리그', '일본 독립리그'] as const) {
  const cand = dispatchOverseasScout(career, region).nextCareer.virtualForeignMarket![0];
  assert.ok(cand.name && !Object.values(career.players).some((p) => p.name === cand.name), cand.name);
}
console.log('virtualForeignNames20261226.test.ts: ALL PASSED');
