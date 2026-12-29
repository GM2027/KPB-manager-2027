/** 파일 이름이 조금 다른 패치 사진을 선수와 연결하고, 애매하면 안내만 하는지 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { compareKoreanNames, linkMisnamedPatchPhotosInPlace } from '../patchPhotoLinker';
import { buildSampleRosterPatchZip, parseRosterPatchZip, resolvePatchPortraitKey } from '../rosterPatchEngine';

assert.equal(compareKoreanNames('가나다', '가다나'), 'swap');
assert.equal(compareKoreanNames('가나율', '가나울'), 'vowel');
assert.equal(compareKoreanNames('가나서', '가나석'), 'near');
assert.equal(compareKoreanNames('가나다', '바나다'), 'different');
assert.equal(compareKoreanNames('가 나다', '가나다'), 'same');

const sample = await parseRosterPatchZip(buildSampleRosterPatchZip(), 'sample.zip');
const career = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 2027, skipPreGameEditor: true });
const all = Object.values(career.players);
const unique = (n: string) => all.filter((p) => p.name === n).length === 1;
const swapped = (n: string) => n[0] + n[2] + n[1];
/** 글자 순서를 바꿔도 같은 구단에 헷갈릴 선수가 없는 국내 선수 */
const pick = (team: string) =>
  all.find(
    (p) =>
      p.teamId === team &&
      p.category === '국내' &&
      p.name.length === 3 &&
      p.name[1] !== p.name[2] &&
      unique(p.name) &&
      !all.some((o) => o.name === swapped(p.name)) &&
      all.filter((o) => o.teamId === team && ['swap', 'vowel'].includes(compareKoreanNames(o.name, swapped(p.name)))).length === 1
  )!;
const typo = pick('SSG');
const wrongFolder = pick('NC');
const ok = pick('KT');
const img = (n: string) => `data:image/png;base64,${n}`;
const make = () => ({
  ...sample,
  teams: {},
  players: [],
  overseasPlayers: [],
  coaches: [],
  portraitBlobs: undefined,
  portraits: {
    [`path::kbo/ssg/${swapped(typo.name)}`]: img('AAAA'),
    [`path::kbo/lt/${wrongFolder.name}`]: img('BBBB'),
    [`path::kbo/kt/${ok.name}`]: img('CCCC'),
    'path::kbo/lg/없는사람임': img('DDDD'),
  } as Record<string, string>,
  portraitAliases: {
    [`SSG::${swapped(typo.name)}`]: `path::kbo/ssg/${swapped(typo.name)}`,
    [`롯데::${wrongFolder.name}`]: `path::kbo/lt/${wrongFolder.name}`,
    [`KT::${ok.name}`]: `path::kbo/kt/${ok.name}`,
    'LG::없는사람임': 'path::kbo/lg/없는사람임',
  } as Record<string, string>,
});
const patch = make();
const report = linkMisnamedPatchPhotosInPlace(patch);
assert.deepEqual(
  report.linked.map((x) => [x.teamId, x.playerName]).sort(),
  [['SSG', typo.name], ['롯데', wrongFolder.name]].sort()
);
assert.deepEqual(report.unlinked, [{ teamId: 'LG', fileName: '없는사람임', playerName: undefined }]);
assert.equal(resolvePatchPortraitKey(patch, typo), `path::kbo/ssg/${swapped(typo.name)}`);
assert.equal(resolvePatchPortraitKey(patch, wrongFolder), `path::kbo/lt/${wrongFolder.name}`);
assert.equal(resolvePatchPortraitKey(patch, ok), `path::kbo/kt/${ok.name}`);

// 다시 실행해도 결과가 같음 (이미 연결된 사진은 다시 알리지 않음)
assert.deepEqual(linkMisnamedPatchPhotosInPlace(patch).linked, []);

// 한 선수에게 두 사진이 걸리면 연결하지 않고 안내
const two = make();
two.portraits[`path::kbo/kia/${typo.name}`] = img('EEEE');
two.portraitAliases[`KIA::${typo.name}`] = `path::kbo/kia/${typo.name}`;
const twoReport = linkMisnamedPatchPhotosInPlace(two);
assert.ok(!twoReport.linked.some((x) => x.playerName === typo.name));
assert.equal(twoReport.unlinked.filter((x) => x.playerName === typo.name).length, 2);

console.log('patchPhotoLinker20261229.test: ALL PASSED');
