/** 외국인·아시아쿼터 영입 후보의 작년 성적 표시 (2027.01.01-3) */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { generateVirtualForeignMarket } from '../../data/kboTeams';
import type { VirtualForeignPoolItem } from '../../types/kbo';
import { getForeignLastSeasonLine, getForeignLastSeasonYear } from '../foreignLastSeason';
import { dispatchOverseasScout } from '../franchiseSystems';
import { getForeignScoutMarket } from '../transactions';

const num = (c: VirtualForeignPoolItem, key: string, season = 2026) =>
  Number(getForeignLastSeasonLine(c, season).cells.find(([k]) => k === key)![1]);
const between = (v: number, lo: number, hi: number, what: string) => assert.ok(v >= lo && v <= hi, `${what} ${v}`);

const career = createNewCareer({ teamId: 'LG', gmName: 't', seed: 77, skipPreGameEditor: true });
const before = JSON.stringify(career);
let market = getForeignScoutMarket(career);
assert.ok(market.length >= 10);
const scouted = dispatchOverseasScout(career, '대만 CPBL').nextCareer;
market = [...market, ...getForeignScoutMarket(scouted)];
for (const c of market) {
  const line = getForeignLastSeasonLine(c, 2026);
  assert.deepEqual(line, getForeignLastSeasonLine({ ...c }, 2026), '같은 후보는 같은 기록');
  assert.equal(line.role, c.role);
  assert.ok(line.cells.every(([, v]) => v && !/NaN|Infinity|undefined/.test(v)), line.text);
  assert.ok(!/MLB|NPB/.test(line.league));
}
assert.equal(JSON.stringify(career), before, '표시만 하고 세이브는 바꾸지 않음');

// 많은 후보: 현실적인 범위, 능력치가 높을수록 평균 성적이 좋지만 완전히 일치하지는 않음
const pool = Array.from({ length: 400 }, (_, i) => generateVirtualForeignMarket(2027, 1000 + i)).flat();
const sp = pool.filter((c) => c.position === 'SP' && c.category === '외국인');
const bat = pool.filter((c) => c.role === '타자' && c.category === '외국인');
for (const c of pool) {
  if (c.role === '투수') {
    between(num(c, 'ERA'), 0.5, 7.5, 'ERA');
    between(num(c, 'WHIP'), 0.7, 2.1, 'WHIP');
  } else {
    between(num(c, '타율'), 0.18, 0.38, '타율');
    between(num(c, 'OPS'), 0.5, 1.2, 'OPS');
    between(num(c, '홈런'), 0, 52, '홈런');
  }
}
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const aaa = (c: VirtualForeignPoolItem) => getForeignLastSeasonLine(c, 2026).league === 'AAA';
const lowEra = sp.filter((c) => aaa(c) && c.ability <= 75).map((c) => num(c, 'ERA'));
const highEra = sp.filter((c) => aaa(c) && c.ability >= 80).map((c) => num(c, 'ERA'));
const lowOps = bat.filter((c) => aaa(c) && c.ability <= 75).map((c) => num(c, 'OPS'));
const highOps = bat.filter((c) => aaa(c) && c.ability >= 80).map((c) => num(c, 'OPS'));
assert.ok(mean(highEra) < mean(lowEra) - 0.4, `ERA ${mean(highEra)} ${mean(lowEra)}`);
assert.ok(mean(highOps) > mean(lowOps) + 0.04, `OPS ${mean(highOps)} ${mean(lowOps)}`);
assert.ok(Math.max(...highEra) > Math.min(...lowEra), '성적만으로 능력치를 가를 수는 없음');
console.log('AAA ERA', mean(lowEra).toFixed(2), mean(highEra).toFixed(2), 'OPS', mean(lowOps).toFixed(3), mean(highOps).toFixed(3));
for (const c of market.slice(0, 12)) console.log(c.position, c.ability, getForeignLastSeasonLine(c, 2026).league, getForeignLastSeasonLine(c, 2026).text);

// 작년 = 지난 시즌. 시즌이 끝난 직후(전환 전)에는 방금 끝난 시즌
assert.equal(getForeignLastSeasonYear({ season: 2027, phase: 'REGULAR_SEASON' } as never), 2026);
assert.equal(getForeignLastSeasonYear({ season: 2027, phase: 'OFFSEASON' } as never), 2027);
assert.equal(getForeignLastSeasonYear({ season: 2028, phase: 'OFFSEASON', offseasonRolledOverSeason: 2028 } as never), 2027);

// NC와 계약한 투수는 영입 후보에 다시 나오지 않음
const names = new Set(Object.values(career.players).filter((p) => p.teamId === 'NC' && p.category === '외국인').map((p) => p.name));
assert.ok(names.has(career.players['2027-NC-SP2'].name));
assert.ok(!getForeignScoutMarket(career).some((c) => names.has(c.name) || c.id === 'scout-woodford'), '계약한 선수가 후보에 중복');
console.log('foreignLastSeason20270101 PASSED');
