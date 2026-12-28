/** 동명이인: 이적해도 이름이 같은 다른 선수의 패치 사진을 쓰지 않음 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { normalizePortraitPatchPathKey } from '../../data/portraitPatchHashIndex';
import { LICENSED_REAL_PLAYER_PORTRAITS, resolveLicensedRealPlayerPhoto } from '../../data/playerPortraitRegistry';
import type { Player } from '../../types/kbo';
import { setActiveCustomPatchPortraits } from '../../utils/customPortraitRegistry';
import { resolvePlayerPortraitSync } from '../playerPortraitEngine';

const c = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 5, skipPreGameEditor: true });
const photoKey = (p: Player) => {
  const url = resolveLicensedRealPlayerPhoto(p)?.url;
  return url?.includes('/portraits/kbo/') ? normalizePortraitPatchPathKey(url) : null;
};
const own = (p: Player) => Boolean(LICENSED_REAL_PLAYER_PORTRAITS[p.permanentId ?? ''] ?? LICENSED_REAL_PLAYER_PORTRAITS[p.id]);
const pick = (team: string) => Object.values(c.players).find((p) => p.teamId === team && p.category === '국내' && own(p) && photoKey(p))!;
const a = pick('KIA');
const b = pick('키움');
a.name = '동명이';
b.name = '동명이';
const img = (n: string) => `data:image/png;base64,${n}`;
const src = (p: Player) => resolvePlayerPortraitSync(p).src;
const portraits: Record<string, string> = {
  [photoKey(a)!]: img('AAAA'),
  [photoKey(b)!]: img('BBBB'),
  'path::kbo/lg/새선수': img('CCCC'),
  'path::kbo/lt/새선수': img('DDDD'),
  'path::kbo/lg/동명이': img('EEEE'),
};
const aliases = {
  'KIA::동명이': photoKey(a)!,
  '키움::동명이': photoKey(b)!,
  'LG::새선수': 'path::kbo/lg/새선수',
  '롯데::새선수': 'path::kbo/lt/새선수',
};
setActiveCustomPatchPortraits(portraits, aliases);

assert.equal(src(a), img('AAAA'));
assert.equal(src(b), img('BBBB'));
// 이름이 같은 선수가 있는 구단으로 이적해도 각자 사진 유지
a.teamId = '키움';
assert.equal(src(a), img('AAAA'));
assert.equal(src(b), img('BBBB'));
a.teamId = 'NC';
assert.equal(src(a), img('AAAA'));

// 이적한 구단 폴더에 이름이 같은 신인 사진이 있어도 본인 사진 유지, 선수 ID 파일은 최우선
setActiveCustomPatchPortraits(portraits, { ...aliases, 'LG::동명이': 'path::kbo/lg/동명이' });
a.teamId = 'LG';
assert.equal(src(a), img('AAAA'));
setActiveCustomPatchPortraits(portraits, { ...aliases, [a.id]: 'path::kbo/lg/동명이' });
assert.equal(src(a), img('EEEE'));

// 사진 등록이 없는 선수: 원소속 구단 폴더의 사진을 이적 후에도 유지
const n = { ...structuredClone(b), id: 'reserve2027-LG-시험', permanentId: undefined, kboOfficialId: undefined, v18SourceId: undefined, name: '새선수', teamId: 'LG' } as unknown as Player;
assert.equal(src(n), img('CCCC'));
n.teamId = '롯데';
assert.equal(src(n), img('CCCC'));

// 사진 등록이 없는 다른 선수가 이름만 같다고 등록 선수 사진을 가져가지 않음
const v = { ...n, id: 'virt-1', name: '동명이', teamId: '키움', originType: 'virtual' } as Player;
assert.notEqual(src(v), img('BBBB'));

setActiveCustomPatchPortraits(null);
console.log('sameNamePortrait20261228.test: ALL PASSED');
