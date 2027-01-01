/** 가상 미국 선수: 이름에 어울리는 프로필 사진 묶음에서 배정 (2027.01.02-1) */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  AMERICAN_NAME_POOL_B,
  VIRTUAL_FOREIGN_NAME_POOLS,
  getAmericanNameGroup,
  isBlockedVirtualForeignName,
  pickVirtualForeignName,
} from '../../data/virtualForeignNames';
import {
  AMERICAN_PORTRAITS_B,
  getVirtualTeamPortraitPool,
  resolveVirtualTeamPortraitUrl,
  syncVirtualForeignTeamPortraitsInPlace,
} from '../../data/virtualForeignTeamPortraits';
import type { Player, TeamId } from '../../types/kbo';
import { SeededRng } from '../rng';

// 1) 두 갈래가 겹치지 않고, 비율이 사진 비율과 비슷함
assert.ok(AMERICAN_NAME_POOL_B.front.every((f) => !VIRTUAL_FOREIGN_NAME_POOLS['미국'].front.includes(f)));
const names = Array.from({ length: 4000 }, (_, i) => pickVirtualForeignName('미국', new SeededRng(i * 7919 + 13), new Set()));
const share = names.filter((n) => getAmericanNameGroup(n) === 'b').length / names.length;
assert.ok(share > 0.22 && share < 0.34, `비율 ${share}`);
assert.ok(names.every((n) => !isBlockedVirtualForeignName(n)));
const bNames = new Set(names.filter((n) => getAmericanNameGroup(n) === 'b'));
assert.ok(bNames.size > 150, `이름 종류 ${bNames.size}`);
// 다른 국적에는 섞이지 않음
for (const nat of ['도미니카', '베네수엘라', '쿠바', '호주', '일본', '대만'] as const) {
  for (let i = 0; i < 300; i++) {
    const n = pickVirtualForeignName(nat, new SeededRng(i + 5), new Set());
    assert.ok(VIRTUAL_FOREIGN_NAME_POOLS[nat].front.some((f) => n.startsWith(f)), n);
  }
}
// 같은 난수를 같은 횟수만 사용 (다른 결과에 영향 없음)
for (let i = 0; i < 200; i++) {
  const a = new SeededRng(i);
  const b = new SeededRng(i);
  const used = new Set<string>();
  pickVirtualForeignName('미국', a, used);
  b.next();
  b.next();
  if (a.next() !== b.next()) assert.ok(used.size === 1);
}

// 2) 구단 합류: 이름 묶음과 사진 묶음이 같고, 한 구단 안에서 겹치지 않음
const career = createNewCareer({ teamId: 'LG', gmName: 't', seed: 3, skipPreGameEditor: true });
const template = Object.values(career.players).find((p) => p.category === '외국인' && p.role === '투수')!;
const teams = Object.keys(AMERICAN_PORTRAITS_B) as TeamId[];
const added: Player[] = [];
for (const teamId of teams) {
  for (const [i, name] of ['말릭 콜먼', '헌터 베넷', '티렐 도슨', '로건 터너'].entries()) {
    const p: Player = {
      ...structuredClone(template), id: `vfor-t-${teamId}-${i}`, permanentId: `vfor-t-${teamId}-${i}`, name, teamId, nationality: '미국',
      originType: 'virtual', rosterTier: '2군', licensedPhotoUrl: undefined, virtualTeamPortrait: undefined,
    };
    career.players[p.id] = p;
    added.push(p);
  }
}
const isB = (p: Player, url: string) => AMERICAN_PORTRAITS_B[p.teamId]!.includes(Number(/_(\d+)\.png$/.exec(url)![1]));
const check = (when: string) => {
  for (const p of added) {
    const url = resolveVirtualTeamPortraitUrl(p)!;
    assert.ok(getVirtualTeamPortraitPool(p.teamId, '미국').includes(url));
    assert.equal(isB(p, url), getAmericanNameGroup(p.name) === 'b', `${when} ${p.teamId} ${p.name} ${url}`);
  }
};
check('동기화 전');
syncVirtualForeignTeamPortraitsInPlace(career);
check('동기화 후');
for (const teamId of teams) {
  const urls = added.filter((p) => p.teamId === teamId).map((p) => p.virtualTeamPortrait!.url);
  assert.equal(new Set(urls).size, urls.length);
}

// 3) 이미 배정된 사진은 바뀌지 않음
const kept = added[0];
const other = getVirtualTeamPortraitPool(kept.teamId, '미국').find((u) => !isB(kept, u) && !added.some((p) => p.virtualTeamPortrait?.url === u))!;
kept.virtualTeamPortrait = { teamId: kept.teamId, url: other };
syncVirtualForeignTeamPortraitsInPlace(career);
assert.equal(kept.virtualTeamPortrait.url, other);

// 4) 묶음 사진을 다 쓰면 같은 국적의 남은 사진 사용
for (let i = 0; i < 9; i++) {
  const p = { ...structuredClone(added[0]), id: `vfor-x-${i}`, permanentId: `vfor-x-${i}`, name: `말콤 ${i}`, teamId: 'KIA' as TeamId, virtualTeamPortrait: undefined };
  career.players[p.id] = p;
}
syncVirtualForeignTeamPortraitsInPlace(career);
const kia = Object.values(career.players).filter((p) => p.teamId === 'KIA' && p.id.startsWith('vfor-')).map((p) => p.virtualTeamPortrait?.url);
assert.ok(kia.every(Boolean) && new Set(kia).size === kia.length);
console.log('americanNamePortrait20270102 PASSED', share.toFixed(3), [...bNames].slice(0, 8).join(', '));
