/** 패치 2026.12.26-2: 로스터 패치로 해외 구단 이름·약자·색상·로고 변경 */
import assert from 'node:assert/strict';
import { getMlbClubMeta } from '../../components/MlbTeamLogo';
import { APB_TEAM_META, formatOverseasClubName, JPB_TEAM_META } from '../../data/overseasLeagueBranding';
import { applyActiveRosterPatchVisuals } from '../../storage/rosterPatchStorage';
import { applyBrandingText } from '../../utils/brandingTextGuard';
import {
  buildOverseasClubTemplate,
  getCustomOverseasClubLogo,
  isOverseasClubDataFile,
  isOverseasClubLogoPath,
  parseOverseasClubOverrides,
  resolveOverseasClubKey,
} from '../../utils/customOverseasClubRegistry';
import { createZipBytes } from '../../utils/zipArchive';
import {
  buildSampleRosterPatchZip,
  exportRosterPatchZipBytes,
  mergeRosterPatchPackages,
  parseRosterPatchZip,
} from '../rosterPatchEngine';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const J = JSON.stringify;

async function run() {
  // 구단 키: 모든 구단이 한글명·영문명·약자로 자기 자신을 찾음
  const metas = [...Object.values(APB_TEAM_META), ...Object.values(JPB_TEAM_META)];
  assert.equal(new Set(metas.map((m) => m.englishName)).size, 42);
  for (const m of metas) {
    for (const s of [m.englishName, m.koreanName, m.abbr, m.abbr.toLowerCase()]) assert.equal(resolveOverseasClubKey(s), m.englishName, s);
  }
  assert.equal(resolveOverseasClubKey('없는 구단'), null);

  // 파일 구분: 해외파 선수 파일·선수 사진 폴더와 섞이지 않음
  for (const f of ['overseas_clubs.json', 'overseas_clubs.csv', 'mlb_teams.json', '해외구단.json']) assert.ok(isOverseasClubDataFile(f), f);
  for (const f of ['overseas.json', 'overseasplayers.json', 'teams.json', '해외파.json']) assert.ok(!isOverseasClubDataFile(f), f);
  for (const f of ['logos/overseas/DTM.png', 'p/logos/MLB/DTM.png', 'logos/npb/OSB.png', 'overseas_logos/DTM.png']) assert.ok(isOverseasClubLogoPath(f), f);
  for (const f of ['logos/LG.png', 'logos/hd/LG.png', 'portraits/kbo/OVERSEAS/홍길동.png', 'kbo/OVERSEAS/홍길동.png']) assert.ok(!isOverseasClubLogoPath(f), f);

  const zip = createZipBytes([
    {
      name: 'overseas_clubs.json',
      data: J({
        MLB: { '디트로이트 모터스': { name: '디트로이트 타이거즈', englishName: 'Detroit Test Tigers', abbr: 'DET', primaryColor: '#112233' } },
        NPB: { OSB: '오사카 시험단' },
        '모르는 구단': 'X',
      }),
    },
    { name: 'overseas.json', data: J([{ permanentId: 'KBO-OVR-0001', name: '시험선수' }]) },
    { name: 'logos/overseas/dtm.png', data: PNG },
    { name: 'logos/overseas/unknown.png', data: PNG },
    { name: 'logos/LG.png', data: PNG },
  ]);
  const patch = await parseRosterPatchZip(zip, 'clubs.zip');
  assert.deepEqual(Object.keys(patch.overseasClubs!).sort(), ['Detroit Motorcars', 'Osaka Bengals']);
  assert.deepEqual(Object.keys(patch.overseasClubLogos!), ['Detroit Motorcars']);
  assert.equal(patch.meta.overseasClubCount, 2);
  assert.equal(patch.meta.overseasClubLogoCount, 1);
  assert.deepEqual(Object.keys(patch.clubLogos), ['LG'], '국내 로고와 섞이지 않음');
  assert.equal(patch.overseasPlayers!.length, 1, '해외파 선수 파일은 그대로 인식');

  // 화면 적용
  applyActiveRosterPatchVisuals(null); // 기본 브랜딩 규칙 준비
  const before = applyBrandingText('디트로이트 모터스와 KIA 타이거즈');
  applyActiveRosterPatchVisuals(patch);
  assert.equal(applyBrandingText('APB 디트로이트 모터스와 계약'), 'APB 디트로이트 타이거즈와 계약', '국내 구단명 규칙이 건드리지 않음');
  assert.equal(applyBrandingText('디트로이트 모터스와 KIA 타이거즈'), before.replace('디트로이트 모터스', '디트로이트 타이거즈'));
  assert.equal(applyBrandingText('Detroit Motorcars / Osaka Bengals / 오사카 뱅갈스'), 'Detroit Test Tigers / 오사카 시험단 / 오사카 시험단');
  assert.equal(applyBrandingText('디트로이트 타이거즈'), '디트로이트 타이거즈', '다시 적용해도 그대로');
  assert.equal(formatOverseasClubName('Detroit Motorcars'), '디트로이트 모터스', '엔진·저장용 이름은 기본값 유지');
  const meta = getMlbClubMeta('디트로이트 모터스');
  assert.deepEqual([meta.abbr, meta.primaryColor], ['DET', '#112233']);
  assert.equal(getMlbClubMeta('오사카 시험단').englishName, 'Osaka Bengals', '바뀐 이름으로도 구단을 찾음');
  assert.ok(getCustomOverseasClubLogo('Detroit Motorcars')!.startsWith('data:image/png'));

  // 병합 · 내보내기 왕복
  const csv = await parseRosterPatchZip(
    createZipBytes([{ name: 'overseas_clubs.csv', data: 'club,name,abbr\nDTM,,DTX\n보스턴 하버러스,보스턴 시험단,\n' }]),
    'more.zip'
  );
  const merged = mergeRosterPatchPackages(patch, csv);
  assert.equal(merged.overseasClubs!['Detroit Motorcars'].abbr, 'DTX');
  assert.equal(merged.overseasClubs!['Detroit Motorcars'].name, '디트로이트 타이거즈');
  assert.equal(merged.meta.overseasClubCount, 3);
  assert.equal(merged.meta.overseasClubLogoCount, 1);
  const back = await parseRosterPatchZip(exportRosterPatchZipBytes({ activePatch: merged }).bytes, 'back.zip');
  assert.deepEqual(back.overseasClubs, merged.overseasClubs);
  assert.deepEqual(back.overseasClubLogos, merged.overseasClubLogos);

  // 해제하면 원래대로
  applyActiveRosterPatchVisuals(null);
  assert.equal(applyBrandingText('디트로이트 모터스와 KIA 타이거즈'), before);
  assert.equal(getMlbClubMeta('디트로이트 모터스').abbr, 'DTM');
  assert.equal(getCustomOverseasClubLogo('Detroit Motorcars'), undefined);

  // 샘플: 전체 구단 목록이 들어 있지만 고치지 않으면 변경 없음
  const tpl = buildOverseasClubTemplate();
  assert.equal(Object.keys(tpl.MLB).length + Object.keys(tpl.NPB).length, 42);
  assert.deepEqual(parseOverseasClubOverrides(tpl), {});
  assert.equal((await parseRosterPatchZip(buildSampleRosterPatchZip(), 's.zip')).overseasClubs, undefined);
  assert.deepEqual(parseOverseasClubOverrides({ DTM: { primaryColor: 'url(x)' } }), {}, '잘못된 색상 무시');

  console.log('overseasClubPatch20261226.test.ts PASSED');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
