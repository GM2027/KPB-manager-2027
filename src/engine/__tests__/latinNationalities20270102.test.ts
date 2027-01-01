/** 가상 외국인의 멕시코·푸에르토리코·파나마 국적 (2027.01.02-1) */
import assert from 'node:assert/strict';
import { generateVirtualForeignMarket } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import { VIRTUAL_FOREIGN_NAME_POOLS, diversifyLatinNationality } from '../../data/virtualForeignNames';
import { normalizeVirtualPortraitNationality } from '../../data/virtualForeignPortraits';
import { resolveVirtualTeamPortraitUrl } from '../../data/virtualForeignTeamPortraits';
import type { CareerSave } from '../../types/kbo';
import { dispatchOverseasScout } from '../franchiseSystems';
import { signForeignCandidate } from '../transactions';

const NEW = ['멕시코', '푸에르토리코', '파나마'] as const;
const photo = { 멕시코: '베네수엘라', 푸에르토리코: '베네수엘라', 파나마: '도미니카' } as const;
for (const n of NEW) assert.equal(normalizeVirtualPortraitNationality(n, '외국인'), photo[n]);

// 중남미 국적만 바뀌고 같은 seed는 같은 결과
for (const n of ['미국', '일본', '대만', '호주']) for (let i = 0; i < 200; i++) assert.equal(diversifyLatinNationality(n, `s${i}`), n);
assert.equal(diversifyLatinNationality('쿠바', 'x'), diversifyLatinNationality('쿠바', 'x'));

// 영입 시장: 세 국적이 모두 나오되 기존 국적이 더 많음, 이름은 국적에 맞음
const count: Record<string, number> = {};
const sample: Record<string, string> = {};
for (let s = 0; s < 200; s++) {
  for (const m of generateVirtualForeignMarket(2027 + (s % 20), 1000 + s * 37)) {
    const nat = m.nationality!;
    count[nat] = (count[nat] ?? 0) + 1;
    if (!(NEW as readonly string[]).includes(nat)) continue;
    assert.equal(m.category, '외국인');
    const { front, back } = VIRTUAL_FOREIGN_NAME_POOLS[nat as '멕시코'];
    const [f, b] = m.name.split(' ');
    assert.ok(front.includes(f) && back.includes(b), m.name);
    sample[nat] = m.name;
  }
}
console.log(count, sample);
assert.ok(count['멕시코'] >= 80, '멕시코');
assert.ok(count['푸에르토리코'] >= 30 && count['파나마'] >= 30);
assert.ok(count['도미니카'] > count['멕시코'] && count['쿠바'] > count['멕시코']);
assert.equal(count['미국'], 400);

// 영입하면 국적이 유지되고 어울리는 나라의 구단 사진을 받음
const base: CareerSave = createNewCareer({ teamId: 'LG', gmName: 't', seed: 9, skipPreGameEditor: true });
base.phase = 'OFFSEASON';
base.finances.cashBalanceBillion = 500;
const code = { 멕시코: 've', 푸에르토리코: 've', 파나마: 'do' } as const;
for (const nat of NEW) {
  const c = dispatchOverseasScout(base, '쿠바 CNS').nextCareer;
  for (const p of Object.values(c.players)) if (p.teamId === 'LG' && p.category === '외국인' && p.rosterTier !== '해외이적') p.rosterTier = '제외후보';
  const cand = c.virtualForeignMarket![0];
  cand.nationality = nat;
  const signed = Object.values(signForeignCandidate(c, cand).nextCareer.players).find((p) => p.name === cand.name && p.teamId === 'LG')!;
  assert.equal(signed.nationality, nat);
  assert.match(resolveVirtualTeamPortraitUrl(signed)!, new RegExp(`/lg/${code[nat]}_`));
}
console.log('latinNationalities20270102 PASSED');
