import assert from 'node:assert/strict';
import { ensureBenchCoachesInPlace } from '../../data/coachesData';
import { createNewCareer } from '../../data/newGameTemplate';
import { KBO_TEAMS } from '../../data/kboTeams';
import { ensureFranchiseState, mergeOfficialAllTimeRecords } from '../franchiseSystems';
import {
  resolveCustomArchiveHolder,
  resolveCustomRetiredLegendName,
} from '../../utils/customHistoryNameRegistry';
import { createZipBytes, readZipEntries } from '../../utils/zipArchive';
import {
  applyRosterPatchToCareerInPlace,
  buildSampleRosterPatchZip,
  exportRosterPatchZipBytes,
  mergeRosterPatchPackages,
  parseRosterPatchZip,
  readImageSize,
} from '../rosterPatchEngine';
import { getCustomInaugurationClubImages } from '../../utils/customInaugurationRegistry';
import { getCustomStadiumImageOverride } from '../../utils/customStadiumImageRegistry';
import {
  getCustomClubSelectImageSnapshot,
  setActiveCustomClubSelectImage,
} from '../../utils/customClubSelectImageRegistry';
import { resolvePlayerPortraitSync } from '../playerPortraitEngine';
import { resolveLicensedPortraitByPermanentId } from '../../data/playerPortraitRegistry';
import { resolveUlsanPortraitUrl } from '../../data/ulsanWhalesPortraits';
import {
  clearActiveRosterPatch,
  getActiveRosterPatch,
  saveActiveRosterPatch,
} from '../../storage/rosterPatchStorage';

// Minimal 1x1 transparent PNG bytes
const TINY_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x60, 0x00, 0x02, 0x00,
  0x00, 0x05, 0x00, 0x01, 0xe9, 0xfa, 0xdc, 0xd8, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
  0xae, 0x42, 0x60, 0x82,
]);

async function runTests() {
  // 1) ZIP 아카이브 왕복 + 단일 래퍼 폴더 자동 제거 + UTF-8 한글 파일명 + __MACOSX 무시
  {
    const zip = createZipBytes([
      { name: 'my_patch_root/patch.json', data: '{"name":"테스트"}' },
      { name: 'my_patch_root/portraits/LG/김패치.png', data: TINY_PNG },
      { name: '__MACOSX/._patch.json', data: 'junk' },
    ]);
    const entries = await readZipEntries(zip);
    assert.equal(entries.length, 2, 'macOS junk entry must be ignored');
    assert.equal(entries[0].path, 'patch.json', 'Wrapper folder must be stripped');
    assert.equal(entries[1].path, 'portraits/LG/김패치.png', 'UTF-8 Korean filename must be preserved');
    console.log('✓ ZIP reader/writer (wrapper strip, UTF-8 Korean, __MACOSX filter)');
  }

  // 2) 샘플 패치 ZIP 자체 생성 및 파싱 검증
  {
    const sampleZip = buildSampleRosterPatchZip();
    const parsedSample = await parseRosterPatchZip(sampleZip, 'KPB_roster_patch_sample.zip');
    assert.ok(parsedSample.meta.name.includes('샘플'));
    assert.equal(parsedSample.meta.teamOverrideCount, 2);
    assert.equal(parsedSample.meta.playerEntryCount, 2); // 1 JSON + 1 CSV
    assert.equal(parsedSample.meta.coachEntryCount, 1);
    console.log('✓ Sample roster patch ZIP generation & parsing');
  }

  // 3) 전체 로스터 패치 ZIP (구단명/구장명 + 기존 선수 수정 + JSON/CSV 신규 선수 + 코치 + 로고 + 프로필 사진) 적용 & 새 게임 자동 반영 & 해제 원복 검증
  {
    const origLgName = KBO_TEAMS.LG.name;
    const origLgStadium = KBO_TEAMS.LG.stadium;

    const baseCareer = createNewCareer({ teamId: 'LG', gmName: '패치테스트', seed: 2027099, skipPreGameEditor: true });
    const firstLgPlayer = Object.values(baseCareer.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군')!;
    assert.ok(firstLgPlayer);

    const customZip = createZipBytes([
      {
        name: 'custom_2027/patch.json',
        data: JSON.stringify({
          name: '2027 커뮤니티 통합 로스터',
          version: '2.1.0',
          author: '테스트제작자',
          description: '통합 로스터·로고·프로필 패치',
        }),
      },
      {
        name: 'custom_2027/teams.json',
        data: JSON.stringify({
          LG: { name: '서울 커스텀즈', shortName: '커스텀', stadium: '서울 커스텀 파크' },
        }),
      },
      {
        name: 'custom_2027/players.json',
        data: JSON.stringify([
          {
            id: firstLgPlayer.id,
            name: '김패치에이스',
            ability: 92,
            potential: 95,
          },
          {
            teamId: 'LG',
            name: '이신규타자',
            role: '타자',
            position: 'CF',
            rosterTier: '1군',
            uniformNumber: 91,
            age: 22,
            ability: 81,
            potential: 89,
            annualSalary: 3.2,
          },
        ]),
      },
      {
        name: 'custom_2027/players.csv',
        data: [
          'teamId,name,role,position,rosterTier,uniformNumber,age,ability,potential,annualSalary',
          '한화,최시브이,투수,SP,1군,94,24,80,87,2.4',
        ].join('\n'),
      },
      {
        name: 'custom_2027/coaches.json',
        data: JSON.stringify([
          { teamId: 'LG', role: '감독', name: '박명장', ability: 90 },
        ]),
      },
      { name: 'custom_2027/logos/LG.png', data: TINY_PNG },
      { name: 'custom_2027/portraits/LG/김패치에이스.png', data: TINY_PNG },
      { name: 'custom_2027/portraits/한화/최시브이.png', data: TINY_PNG },
    ]);

    const pkg = await parseRosterPatchZip(customZip, 'custom_2027.zip');
    assert.equal(pkg.meta.name, '2027 커뮤니티 통합 로스터');
    assert.equal(pkg.meta.version, '2.1.0');
    assert.equal(pkg.meta.logoCount, 1);
    assert.equal(pkg.meta.portraitCount, 2);

    // 진행 중 세이브에 즉시 적용
    const summary = applyRosterPatchToCareerInPlace(baseCareer, pkg);
    assert.equal(summary.teamsUpdated, 1);
    assert.equal(summary.playersUpdated, 1);
    assert.equal(summary.playersCreated, 2);
    assert.equal(summary.coachesUpdated, 1);
    assert.equal(summary.logosUpdated, 1);
    assert.ok(summary.portraitsLinked >= 2);
    assert.equal(baseCareer.players[firstLgPlayer.id].name, '김패치에이스');
    assert.equal(baseCareer.players[firstLgPlayer.id].ability, 92);
    assert.equal(baseCareer.players[firstLgPlayer.id].potential, 95);
    assert.ok(baseCareer.customTeamLogos?.LG?.startsWith('data:image/png;base64,'));
    assert.equal(baseCareer.customTeamNames?.LG?.name, '서울 커스텀즈');
    assert.equal(baseCareer.coaches.LG.find((c) => c.role === '감독')?.name, '박명장');
    assert.equal(baseCareer.teams.LG.lineupOrder.length, 9);
    assert.ok(Object.values(baseCareer.players).some((p) => p.teamId === '한화' && p.name === '최시브이'));

    // 전역 저장 후 새 게임 자동 적용 + 커스텀 패치 프로필 리졸버 동작 확인
    await saveActiveRosterPatch(pkg);
    assert.equal(getActiveRosterPatch()?.meta.name, '2027 커뮤니티 통합 로스터');
    assert.equal(KBO_TEAMS.LG.name, '서울 커스텀즈');
    assert.equal(KBO_TEAMS.LG.stadium, '서울 커스텀 파크');

    const freshCareer = createNewCareer({ teamId: 'LG', gmName: '새게임', seed: 2027100 });
    const patchedNew = Object.values(freshCareer.players).find((p) => p.name === '김패치에이스');
    assert.ok(patchedNew, 'New game must automatically apply installed ZIP roster patch');
    const resolvedPortrait = resolvePlayerPortraitSync(patchedNew!);
    assert.equal(resolvedPortrait.license, 'custom-patch');
    assert.ok(resolvedPortrait.src.startsWith('data:image/png;base64,'));

    // 패치 해제 시 기본값 원복 검증
    await clearActiveRosterPatch();
    assert.equal(getActiveRosterPatch(), null);
    assert.equal(KBO_TEAMS.LG.name, origLgName);
    assert.equal(KBO_TEAMS.LG.stadium, origLgStadium);
    console.log('✓ Full ZIP roster patch apply, new-game auto-apply, portrait resolve, and clean reset');
  }

  // 취임식 장면 이미지 패치: 폴더 인식 · 장면 매핑 · 비율 · 설정 JSON · 전역 레지스트리 적용/해제
  {
    const zip = createZipBytes([
      { name: '취임식_실제로고/lg/01_welcome.png', data: TINY_PNG },
      { name: '취임식_실제로고/lg/04_contract.webp', data: TINY_PNG },
      { name: '취임식_실제로고/hanwha/06_gm_office.jpg', data: TINY_PNG },
      { name: '취임식_실제로고/HH/02_announcement.png', data: TINY_PNG },
      { name: 'inauguration/두산/stadium.png', data: TINY_PNG },
      { name: 'inauguration/unknown_club/01_welcome.png', data: TINY_PNG },
      { name: 'inauguration/lg/notes.txt', data: 'ignore' },
      { name: 'inauguration.json', data: '{"lg":{"focus":{"welcome":[0.7,0.4],"04":[2,-1]},"stamp":[0.3,0.76]},"kt":{"stamp":[0.5,0.5]}}' },
    ]);
    const pkg = await parseRosterPatchZip(zip, 'inauguration_only.zip');
    const imgs = pkg.inaugurationImages!;
    assert.ok(imgs, 'inauguration images must be parsed');
    assert.deepEqual(Object.keys(imgs).sort(), ['LG', '두산', '한화'].sort(), 'clubs without scenes (kt) / unknown folders are dropped');
    assert.deepEqual(Object.keys(imgs.LG!.scenes).sort(), ['contract', 'welcome']);
    assert.ok(imgs.LG!.scenes.welcome!.startsWith('data:image/png;base64,'));
    assert.deepEqual(Object.keys(imgs['한화']!.scenes).sort(), ['announcement', 'office']);
    assert.ok(imgs['두산']!.scenes.stadium);
    assert.equal(imgs.LG!.aspect, 1, '1x1 PNG aspect from header');
    assert.deepEqual(imgs.LG!.focus, { welcome: [0.7, 0.4], contract: [1, 0] }, 'focus clamped to 0..1');
    assert.deepEqual(imgs.LG!.stamp, [0.3, 0.76]);
    assert.equal(pkg.meta.inaugurationImageCount, 5);
    assert.equal(pkg.players.length, 0);

    await saveActiveRosterPatch(pkg);
    assert.ok(getCustomInaugurationClubImages('LG')?.scenes.welcome);
    assert.equal(getCustomInaugurationClubImages('KT'), null);
    await clearActiveRosterPatch();
    assert.equal(getCustomInaugurationClubImages('LG'), null, 'patch reset clears inauguration images');

    // 이미지 헤더 크기 읽기 (WebP VP8X / JPEG SOF0)
    const webp = new Uint8Array(30);
    webp.set([...'RIFF'].map((ch) => ch.charCodeAt(0)), 0);
    webp.set([...'WEBPVP8X'].map((ch) => ch.charCodeAt(0)), 8);
    webp.set([0x7f, 0x07, 0x00, 0xc7, 0x02, 0x00], 24); // 1920 x 712
    assert.deepEqual(readImageSize(webp), { width: 1920, height: 712 });
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0xf4, 0x05, 0x40, 0x03, 0, 0, 0, 0, 0]);
    assert.deepEqual(readImageSize(jpg), { width: 1344, height: 756 });

    // 취임식 폴더 하나만 통째로 압축한 경우 (최상위 폴더 자동 제거 후에도 인식)
    const folderOnly = await parseRosterPatchZip(
      createZipBytes([
        { name: '취임식_실제로고_20261218/lg/01_welcome.webp', data: TINY_PNG },
        { name: '취임식_실제로고_20261218/kia/05_stadium.webp', data: TINY_PNG },
      ]),
      'folder_only.zip'
    );
    assert.deepEqual(Object.keys(folderOnly.inaugurationImages ?? {}).sort(), ['KIA', 'LG']);
    const inaugOnly = await parseRosterPatchZip(
      createZipBytes([{ name: 'inauguration/nc/03_press_conference.png', data: TINY_PNG }]),
      'inaug_only.zip'
    );
    assert.ok(inaugOnly.inaugurationImages?.NC?.scenes.press);

    // 기존 패치(취임식 필드 없음)는 그대로 동작
    const legacy = await parseRosterPatchZip(createZipBytes([{ name: 'logos/LG.png', data: TINY_PNG }]), 'legacy.zip');
    assert.equal(legacy.inaugurationImages, undefined);
    assert.equal(legacy.meta.inaugurationImageCount, undefined);
    assert.equal(legacy.stadiumImages, undefined);
    assert.equal(legacy.meta.stadiumImageCount, undefined);
    console.log('✓ Inauguration cinematic images via ZIP roster patch (folder/scene mapping, aspect, settings, registry)');
  }

  // 4) 스타디움 이미지 패치: 구단별 기존/신구장 슬롯 · 구단 단축형 파일명 · 신생 구단 · 잠실 teamId 우선 매칭 · 폴더 단독 압축 · 해제 원복
  {
    const zip = createZipBytes([
      { name: 'stadiums/lg/existing.jpg', data: TINY_PNG },
      { name: 'stadiums/doosan/existing.png', data: TINY_PNG },
      { name: 'stadiums/lotte/new-1.webp', data: TINY_PNG },
      { name: 'stadiums/한화/신구장3.jpg', data: TINY_PNG },
      { name: 'stadiums/KT.png', data: TINY_PNG },
      { name: 'stadiums/expansion/base-1.webp', data: TINY_PNG },
      { name: 'stadiums/unknown/existing.jpg', data: TINY_PNG },
    ]);
    const pkg = await parseRosterPatchZip(zip, 'stadiums_patch.zip');
    assert.equal(pkg.meta.stadiumImageCount, 6);
    assert.ok(pkg.stadiumImages?.LG?.existing?.startsWith('data:image/jpeg;base64,'));
    assert.ok(pkg.stadiumImages?.['두산']?.existing?.startsWith('data:image/png;base64,'));
    assert.ok(pkg.stadiumImages?.['롯데']?.['new-1']?.startsWith('data:image/webp;base64,'));
    assert.ok(pkg.stadiumImages?.['한화']?.['new-3']?.startsWith('data:image/jpeg;base64,'));
    assert.ok(pkg.stadiumImages?.KT?.existing?.startsWith('data:image/png;base64,'));
    assert.ok(pkg.stadiumImages?.['신생']?.['base-1']?.startsWith('data:image/webp;base64,'));

    await saveActiveRosterPatch(pkg);
    // 잠실 공동 구장 경로(/stadiums/lg/existing.jpg)에서도 두산 teamId가 전달되면 두산 패치 이미지 우선 반환
    assert.equal(getCustomStadiumImageOverride('/stadiums/lg/existing.jpg', '두산'), pkg.stadiumImages?.['두산']?.existing);
    assert.equal(getCustomStadiumImageOverride('/stadiums/lg/existing.jpg', 'LG'), pkg.stadiumImages?.LG?.existing);
    assert.equal(getCustomStadiumImageOverride('/stadiums/lotte/new-1.jpg', '롯데'), pkg.stadiumImages?.['롯데']?.['new-1']);
    assert.equal(getCustomStadiumImageOverride('/stadiums/kt/existing.jpg', 'KT'), pkg.stadiumImages?.KT?.existing);
    assert.equal(getCustomStadiumImageOverride('/stadiums/expansion/base-1.webp', '신생'), pkg.stadiumImages?.['신생']?.['base-1']);
    assert.equal(getCustomStadiumImageOverride('/stadiums/nc/existing.jpg', 'NC'), null);

    // 스타디움 폴더 하나만 통째로 압축한 경우 (래퍼 폴더 제거 후에도 rawPath로 인식)
    const folderOnly = await parseRosterPatchZip(
      createZipBytes([
        { name: '가상_스타디움/samsung/existing.jpg', data: TINY_PNG },
        { name: '가상_스타디움/kia/new-2.png', data: TINY_PNG },
      ]),
      'stadium_folder_only.zip'
    );
    assert.equal(folderOnly.meta.stadiumImageCount, 2);
    assert.ok(folderOnly.stadiumImages?.['삼성']?.existing);
    assert.ok(folderOnly.stadiumImages?.KIA?.['new-2']);

    await clearActiveRosterPatch();
    assert.equal(getCustomStadiumImageOverride('/stadiums/lg/existing.jpg', 'LG'), null, 'patch reset clears stadium images');
    console.log('✓ Stadium images via ZIP roster patch (club/slot, flat file, shared Jamsil teamId priority, folder-only, reset)');
  }

  // 5) public_portraits 통합 폴더 구조 (kbo / ulsan / virtual/rookies / virtual-team) + 패치 병합 + 해제 원복
  {
    const baseCareer = createNewCareer({ teamId: '한화', gmName: '프로필검증', seed: 2027111, skipPreGameEditor: true });
    const hhAce = Object.values(baseCareer.players).find((p) => p.teamId === '한화' && p.name === '류현준');
    assert.ok(hhAce, '한화 류현준 must exist in base career');

    const portraitPackZip = createZipBytes([
      { name: 'public_portraits/kbo/HH/류현준.png', data: TINY_PNG },
      { name: 'public_portraits/kbo/OVERSEAS/이정휘.png', data: TINY_PNG },
      { name: 'public_portraits/ulsan/alex-hall.png', data: TINY_PNG },
      { name: 'public_portraits/virtual/rookies/hh/hh_1.png', data: TINY_PNG },
      { name: 'public_portraits/virtual/rookies/hh/hh_v3_7.png', data: TINY_PNG },
      { name: 'public_portraits/virtual-team/hanwha/us_1.png', data: TINY_PNG },
    ]);

    const portraitPkg = await parseRosterPatchZip(portraitPackZip, 'public_portraits.zip');
    assert.equal(portraitPkg.meta.portraitCount, 6);

    // 기존 스타디움 패치에 프로필 전용 ZIP을 병합해도 기존 스타디움 패치가 유지됨
    const stadiumPkg = await parseRosterPatchZip(
      createZipBytes([{ name: 'stadiums/hanwha/existing.jpg', data: TINY_PNG }]),
      'stadium_only.zip'
    );
    const merged = mergeRosterPatchPackages(stadiumPkg, portraitPkg);
    assert.equal(merged.meta.portraitCount, 6);
    assert.equal(merged.meta.stadiumImageCount, 1);

    await saveActiveRosterPatch(merged);
    assert.ok(getCustomStadiumImageOverride('/stadiums/hanwha/existing.jpg', '한화'));

    // 국내 선수 (kbo/HH/*)
    const hhResolved = resolvePlayerPortraitSync(hhAce!);
    assert.equal(hhResolved.license, 'custom-patch');
    assert.ok(hhResolved.src.startsWith('data:image/png;base64,'));

    // 해외파 선수 (kbo/OVERSEAS/*)
    const ovResolved = resolveLicensedPortraitByPermanentId('KBO-OVR-0001', '이정휘');
    assert.equal(ovResolved?.license, 'custom-patch');
    assert.ok(ovResolved?.url.startsWith('data:image/png;base64,'));

    // 울산 웨일즈 선수 (ulsan/*)
    const ulsanUrl = resolveUlsanPortraitUrl({ id: 'ulsan-alex-hall', name: '알렉스 홀' });
    assert.ok(ulsanUrl?.startsWith('data:image/png;base64,'));

    // 가상 신인 (virtual/rookies/*)
    const fakeRookie = {
      ...hhAce!,
      id: 'draft-2028-hh-1',
      permanentId: 'KBO-PL-DRAFT-TEST-1',
      kboOfficialId: undefined,
      v18SourceId: undefined,
      name: '가상신인테스트',
      licensedPhotoUrl: '/portraits/virtual/rookies/hh/hh_1.png',
    };
    const rookieResolved = resolvePlayerPortraitSync(fakeRookie);
    assert.equal(rookieResolved.license, 'custom-patch');
    assert.ok(rookieResolved.src.startsWith('data:image/png;base64,'));
    // 새 묶음(v4)이 없는 이전 패치: 같은 구단의 v2·v3 사진으로 대신, 그 구단 사진이 전혀 없으면 실루엣
    const v4Fallback = resolvePlayerPortraitSync({ ...fakeRookie, licensedPhotoUrl: '/portraits/virtual/rookies/hh/hh_v4_12.png' });
    assert.equal(v4Fallback.license, 'custom-patch');
    assert.ok(v4Fallback.src.startsWith('data:image/png;base64,'));
    assert.equal(
      resolvePlayerPortraitSync({ ...fakeRookie, teamId: '키움', licensedPhotoUrl: '/portraits/virtual/rookies/wo/wo_v4_12.png' }).sourceType,
      'silhouette'
    );

    // 구단 합류 가상 외국인 (virtual-team/*)
    const fakeVForeign = {
      ...hhAce!,
      id: 'vfor-2028-hh-1',
      permanentId: 'KBO-PL-VFOR-TEST-1',
      kboOfficialId: undefined,
      v18SourceId: undefined,
      name: '가상외인테스트',
      category: '외국인' as const,
      nationality: '미국',
      licensedPhotoUrl: undefined,
      virtualTeamPortrait: { teamId: '한화' as const, url: '/portraits/virtual-team/hanwha/us_1.png' },
    };
    const vforResolved = resolvePlayerPortraitSync(fakeVForeign);
    assert.equal(vforResolved.license, 'custom-patch');
    assert.ok(vforResolved.src.startsWith('data:image/png;base64,'));

    // 해제 시 실루엣 원복
    await clearActiveRosterPatch();
    assert.equal(resolvePlayerPortraitSync(hhAce!).sourceType, 'silhouette');
    console.log('✓ public_portraits structure (kbo, overseas, ulsan, virtual/rookies, virtual-team) + merge + reset');
  }

  // 6) 현재 세이브·에디터·활성 패치 -> 공유용 ZIP 내보내기 및 재적용 왕복 검증
  {
    const baseCareer = createNewCareer({ teamId: 'LG', gmName: '내보내기테스트', seed: 2027222, skipPreGameEditor: true });
    baseCareer.customTeamNames = {
      LG: { name: '서울 커스텀 익스포트', shortName: '익스포트', stadium: '서울 익스포트 돔' },
    };
    const firstLg = Object.values(baseCareer.players).find((p) => p.teamId === 'LG' && p.rosterTier === '1군')!;
    firstLg.name = '김내보내기';
    firstLg.ability = 91;
    firstLg.potential = 95;

    const stadiumPkg = await parseRosterPatchZip(
      createZipBytes([
        { name: 'logos/LG.png', data: TINY_PNG },
        { name: 'stadiums/lg/existing.jpg', data: TINY_PNG },
        { name: 'inauguration/lg/01_welcome.png', data: TINY_PNG },
        { name: 'choose-your-club.png', data: TINY_PNG },
      ]),
      'base_visuals.zip'
    );
    assert.equal(stadiumPkg.meta.hasClubSelectImage, true);
    assert.ok(stadiumPkg.clubSelectImage?.startsWith('data:image/png;base64,'));

    const exported = exportRosterPatchZipBytes({
      name: '공유용 커스텀 로스터',
      version: '3.0.0',
      career: baseCareer,
      activePatch: stadiumPkg,
    });
    assert.equal(exported.teamCount, 10);
    assert.ok(exported.playerCount >= 800);
    assert.ok(exported.coachCount >= 10);
    assert.equal(exported.logoCount, 1);
    assert.equal(exported.stadiumImageCount, 1);
    assert.equal(exported.inaugurationImageCount, 1);
    assert.equal(exported.hasClubSelectImage, true);

    const reimported = await parseRosterPatchZip(exported.bytes, exported.fileName);
    assert.equal(reimported.meta.name, '공유용 커스텀 로스터');
    assert.equal(reimported.meta.version, '3.0.0');
    assert.equal(reimported.teams.LG?.name, '서울 커스텀 익스포트');
    assert.equal(reimported.teams.LG?.stadium, '서울 익스포트 돔');
    assert.equal(reimported.meta.logoCount, 1);
    assert.equal(reimported.meta.stadiumImageCount, 1);
    assert.equal(reimported.meta.inaugurationImageCount, 1);
    assert.equal(reimported.meta.hasClubSelectImage, true);
    assert.ok(reimported.clubSelectImage?.startsWith('data:image/png;base64,'));
    assert.ok(reimported.players.some((p) => p.id === firstLg.id && p.name === '김내보내기' && p.ability === 91));
    console.log('✓ Export current career/editor/visual patch to ZIP & round-trip re-import');
  }

  // 7) 새 게임 구단 선택 배너 (CHOOSE YOUR CLUB) 단독 ZIP · 경로 변형 · 병합 · 저장/해제 검증
  {
    const standaloneKorean = await parseRosterPatchZip(
      createZipBytes([{ name: '구단선택/banner.png', data: TINY_PNG }]),
      'club_select_only.zip'
    );
    assert.equal(standaloneKorean.meta.hasClubSelectImage, true);
    assert.ok(standaloneKorean.clubSelectImage?.startsWith('data:image/png;base64,'));

    const viaGmflowPath = await parseRosterPatchZip(
      createZipBytes([{ name: 'cinematics/gmflow/choose-your-club.jpg', data: TINY_PNG }]),
      'gmflow_banner.zip'
    );
    assert.equal(viaGmflowPath.meta.hasClubSelectImage, true);
    assert.ok(viaGmflowPath.clubSelectImage?.startsWith('data:image/jpeg;base64,'));

    const merged = mergeRosterPatchPackages(standaloneKorean, viaGmflowPath);
    assert.equal(merged.meta.hasClubSelectImage, true);
    assert.ok(merged.clubSelectImage?.startsWith('data:image/jpeg;base64,'));

    await saveActiveRosterPatch(merged);
    assert.equal(getCustomClubSelectImageSnapshot(), merged.clubSelectImage);

    await clearActiveRosterPatch();
    assert.equal(getCustomClubSelectImageSnapshot(), null);
    setActiveCustomClubSelectImage(null);
    console.log('✓ Club select (CHOOSE YOUR CLUB) banner image via ZIP roster patch (standalone, paths, merge, reset)');
  }

  // 8) 감독·코치 이름 패치 (patch.json 팀맵 · managers.json · teams.json.manager · coaches.csv · FA 감독 · 병합 · 저장 재로딩 중복방지)
  {
    const baseCareer = createNewCareer({ teamId: 'LG', gmName: '감독테스트', seed: 2027333, skipPreGameEditor: true });
    const faFirstMgr = (baseCareer.faCoaches ?? []).find((c) => c.role === '감독');
    assert.ok(faFirstMgr, 'FA manager exists');
    const origFaMgrName = faFirstMgr!.name;

    const patchA = await parseRosterPatchZip(
      createZipBytes([
        {
          name: 'patch.json',
          data: JSON.stringify({
            name: '감독 패치 A',
            version: '1.0',
            coaches: {
              LG: [{ role: '감독', name: '염경엽' }],
            },
          }),
        },
        {
          name: 'teams.json',
          data: JSON.stringify({
            삼성: { name: '삼성 라이온즈', manager: '박진만' },
          }),
        },
        {
          name: 'managers.json',
          data: JSON.stringify({
            KT: '이강철',
          }),
        },
        {
          name: 'coaches.csv',
          data: [
            'teamId,role,matchName,name',
            '두산,manager,,김원형',
            `FA,감독,${origFaMgrName},김경문테스트`,
          ].join('\n'),
        },
      ]),
      'coach_formats.zip'
    );

    const patchB = await parseRosterPatchZip(
      createZipBytes([
        {
          name: 'coaches.json',
          data: JSON.stringify({
            한화: { 감독: '김경문' },
          }),
        },
      ]),
      'hanwha_mgr_only.zip'
    );

    // 병합 시 기존 A의 감독 패치를 덮어쓰지 않고 유지 + B 추가
    const mergedCoachesPkg = mergeRosterPatchPackages(patchA, patchB);
    const applied = applyRosterPatchToCareerInPlace(baseCareer, mergedCoachesPkg);
    assert.ok(applied.coachesUpdated >= 6, `expected >= 6 coaches updated, got ${applied.coachesUpdated}`);
    assert.equal(baseCareer.coaches.LG.find((c) => c.role === '감독')?.name, '염경엽');
    assert.equal(baseCareer.coaches['삼성'].find((c) => c.role === '감독')?.name, '박진만');
    assert.equal(baseCareer.coaches.KT.find((c) => c.role === '감독')?.name, '이강철');
    assert.equal(baseCareer.coaches['두산'].find((c) => c.role === '감독')?.name, '김원형');
    assert.equal(baseCareer.coaches['한화'].find((c) => c.role === '감독')?.name, '김경문');
    assert.ok(
      (baseCareer.faCoaches ?? []).some((c) => c.id === faFirstMgr!.id && c.name === '김경문테스트'),
      'FA manager name updated'
    );
    // KT 수석코치 경력 메모의 구 감독명도 함께 갱신 확인
    const ktBench = baseCareer.coaches.KT.find((c) => c.role === '수석코치');
    assert.ok(!ktBench?.careerNote?.includes('이강찬'), 'teammate careerNote updated from old manager name');

    // 저장 재로딩 시(ensureBenchCoachesInPlace) 이름 바뀐 FA 감독의 원본 시드가 중복 재주입되지 않아야 함
    ensureBenchCoachesInPlace(baseCareer);
    assert.ok(
      !(baseCareer.faCoaches ?? []).some((c) => c.name === origFaMgrName),
      `Renamed FA coach (${origFaMgrName}) must not be duplicated on reload`
    );

    // 내보내기 -> 재적용 왕복 검증 (FA 감독 포함)
    const expZip = exportRosterPatchZipBytes({ career: baseCareer, activePatch: mergedCoachesPkg });
    const reimp = await parseRosterPatchZip(expZip.bytes, expZip.fileName);
    assert.ok(reimp.coaches.some((c) => c.teamId === 'LG' && c.role === '감독' && c.name === '염경엽'));
    assert.ok(reimp.coaches.some((c) => c.teamId === 'FA' && c.name === '김경문테스트'));
    console.log('✓ Coach & manager name patching (patch.json map, teams.json.manager, managers.json, coaches.csv, FA coaches, merge, reload dedup, export round-trip)');
  }

  // 15) KPB 역대 공식 기록 아카이브 + 영구결번 레전드 이름 패치 (자동 현역 연동 + legends.json/records.json/CSV + 재로딩 보존 + 내보내기 왕복 + 원복)
  {
    const career = createNewCareer({ teamId: '삼성', gmName: '테스트단장', seed: 2027444, skipPreGameEditor: true });
    ensureFranchiseState(career);

    const choiJin = Object.values(career.players).find((p) => p.name === '최진' && p.teamId === 'SSG');
    const yangHyunJung = Object.values(career.players).find((p) => p.name === '양현중' && p.teamId === 'KIA');
    assert.ok(choiJin && yangHyunJung, 'expected 최진 and 양현중 in base roster');

    const legendZip = createZipBytes([
      {
        name: 'players.json',
        data: JSON.stringify([
          { id: choiJin!.id, name: '최정' },
          { id: yangHyunJung!.id, name: '양현종' },
        ]),
      },
      {
        name: 'legends.json',
        data: JSON.stringify({
          retiredNumbers: [
            { teamId: '삼성', number: 36, name: '이승엽' },
            { teamId: '롯데', number: 11, matchName: '최동완', name: '최동원' },
          ],
          nameMap: {
            선동연: '선동열',
            오승훈: '오승환',
          },
        }),
      },
      {
        name: 'records.json',
        data: JSON.stringify([
          { label: 'KPB 통산 최다승', holder: '송진우 (한화 · 영구결번)' },
        ]),
      },
      {
        name: '영구결번.csv',
        data: ['teamId,number,matchName,name', 'LG,33,박용태,박용택'].join('\n'),
      },
    ]);

    const parsedHist = await parseRosterPatchZip(legendZip, 'legends_archive_patch.zip');
    assert.ok((parsedHist.meta.historyNameCount ?? 0) >= 6, 'historyNameCount populated');

    await saveActiveRosterPatch(parsedHist);
    assert.equal(resolveCustomRetiredLegendName('삼성', 36, '이승열'), '이승엽');
    assert.equal(resolveCustomRetiredLegendName('LG', 33, '박용태'), '박용택');
    assert.equal(
      resolveCustomArchiveHolder('KBO 통산 최다승', '송진욱 (한화 · 영구결번)'),
      '송진우 (한화 · 영구결번)'
    );

    const appliedHist = applyRosterPatchToCareerInPlace(career, parsedHist);
    assert.ok((appliedHist.historyNamesUpdated ?? 0) >= 8, `expected >=8 history updates, got ${appliedHist.historyNamesUpdated}`);

    // 현역 선수 리네임(최진->최정, 양현중->양현종)이 KPB 역대 공식 기록 아카이브에 자동 반영
    const hrRec = career.leagueHistory?.clubRecords.find((r) => r.label === 'KBO 통산 최다 홈런');
    const soRec = career.leagueHistory?.clubRecords.find((r) => r.label === 'KBO 통산 최다 탈삼진');
    const seasonHrRec = career.leagueHistory?.clubRecords.find((r) => r.label === '한 시즌 최다 홈런');
    const winsRec = career.leagueHistory?.clubRecords.find((r) => r.label === 'KBO 통산 최다승');
    const eraRec = career.leagueHistory?.clubRecords.find((r) => r.label === 'KBO 통산 최저 ERA (1000IP+)');
    const svRec = career.leagueHistory?.clubRecords.find((r) => r.label === 'KBO 통산 최다 세이브');
    assert.equal(hrRec?.holder, '최정 (SSG · 현역)');
    assert.equal(soRec?.holder, '양현종 (KIA · 현역)');
    assert.equal(seasonHrRec?.holder, '이승엽 (삼성)');
    assert.equal(winsRec?.holder, '송진우 (한화 · 영구결번)');
    assert.equal(eraRec?.holder, '선동열 (KIA · 영구결번)');
    assert.equal(svRec?.holder, '오승환 (삼성 · 영구결번)');

    // 영구결번 · 명예의 전당 · 구단 레전드 HOF 모두 반영 확인
    const ss36 = career.leagueHistory?.retiredNumbers.find((r) => r.teamId === '삼성' && r.number === 36);
    const lt11 = career.leagueHistory?.retiredNumbers.find((r) => r.teamId === '롯데' && r.number === 11);
    const lg33 = career.leagueHistory?.retiredNumbers.find((r) => r.teamId === 'LG' && r.number === 33);
    const hof36 = career.leagueHistory?.hallOfFame.find((h) => h.playerId === 'hof-이승열');
    const clubHof36 = career.clubLegendsHof?.find((c) => c.teamId === '삼성' && c.uniformNumber === 36);
    assert.equal(ss36?.playerName, '이승엽');
    assert.equal(lt11?.playerName, '최동원');
    assert.equal(lg33?.playerName, '박용택');
    assert.equal(hof36?.playerName, '이승엽');
    assert.equal(clubHof36?.playerName, '이승엽');

    // 재로딩(ensureFranchiseState + mergeOfficialAllTimeRecords) 후에도 패치 이름이 원복되거나 HOF 중복 생성되지 않아야 함
    const hofCountBefore = career.leagueHistory!.hallOfFame.length;
    ensureFranchiseState(career);
    assert.equal(career.leagueHistory!.hallOfFame.length, hofCountBefore, 'HOF must not duplicate renamed legend on reload');
    const mergedRecords = mergeOfficialAllTimeRecords(career.leagueHistory!.clubRecords);
    assert.equal(mergedRecords.find((r) => r.label === 'KBO 통산 최다 홈런')?.holder, '최정 (SSG · 현역)');
    assert.equal(mergedRecords.find((r) => r.label === '한 시즌 최다 홈런')?.holder, '이승엽 (삼성)');

    // 내보내기 -> 재파싱 왕복 검증
    const exported = exportRosterPatchZipBytes({ career, activePatch: parsedHist });
    assert.ok(exported.historyNameCount >= 30, 'exported legends.json entries included');
    const reparsed = await parseRosterPatchZip(exported.bytes, exported.fileName);
    assert.equal(reparsed.retiredNumberNames?.['삼성::36'], '이승엽');
    assert.equal(reparsed.retiredNumberNames?.['LG::33'], '박용택');
    assert.equal(reparsed.recordHolderOverrides?.['kbo 통산 최다 홈런'], '최정 (SSG · 현역)');

    // 패치 해제 시 전역 레지스트리 원복 확인
    await clearActiveRosterPatch();
    assert.equal(resolveCustomRetiredLegendName('삼성', 36, '이승열'), '이승열');
    assert.equal(
      resolveCustomArchiveHolder('KBO 통산 최다승', '송진욱 (한화 · 영구결번)'),
      '송진욱 (한화 · 영구결번)'
    );
    console.log('✓ Archive & retired legend name patching (active auto-sync, legends/records/CSV, reload preservation, export round-trip, reset)');
  }

  console.log('rosterPatchZip.test: ALL PASSED');
}

void runTests();
