/**
 * 부산 사직야구장 3D 구장 — 사용자 제공 원본 OBJ 모델 직접 사용 · 자동 선택 · 표시 규격 · 사직 전광판 · 안개 표시 제거 점검 (표시 전용 기능)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isBigboardShell, isNativeShell, isSajikBoardShell, stadiumShellKey } from '../../live3d/scene/StadiumShell';
import { SAJIK_STADIUM_DIMENSIONS } from '../../live3d/fieldGeometry';
import { KBO_TEAMS } from '../../data/kboTeams';
import { stadiumNameForShellMatch } from '../../live3d/stadiumAlias';

const ROOT = process.cwd();
const DIR = path.join(ROOT, 'public/live3d/stadiums/sajik_original');
let passed = 0;
const t = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

const LOTTE_STADIUM = (KBO_TEAMS as Record<string, { stadium?: string }>)['롯데']?.stadium ?? '';

t('롯데 홈 구장 이름 → 사직 원본 모델(lotte 키) 자동 선택 · 사직 전광판', () => {
  // 가상 리그 구장명도 3D 판정에서는 사직 모델로 연결 (stadiumAlias)
  assert.ok(stadiumNameForShellMatch(LOTTE_STADIUM).includes('사직'), `롯데 stadium name: ${LOTTE_STADIUM}`);
  for (const season of [2026, 2027, 2030, undefined]) assert.equal(stadiumShellKey(LOTTE_STADIUM, '롯데', season), 'lotte');
  assert.equal(stadiumShellKey('부산 사직야구장', '롯데', 2027), 'lotte');
  assert.ok(isNativeShell('lotte'), '실제 크기 모델(원점 = 홈플레이트)');
  assert.ok(isSajikBoardShell('lotte'));
  assert.ok(!isBigboardShell('lotte'));
  assert.ok(!isSajikBoardShell('ssg_landers') && !isSajikBoardShell('kia'));
  assert.equal(stadiumShellKey('인천 SSG 랜더스필드', 'SSG', 2027), 'ssg_landers');
  assert.equal(stadiumShellKey('광주-기아 챔피언스 필드', 'KIA', 2027), 'kia');
});

t('표시 규격 = 원본 모델 담장 측정값 (좌 100.6 · 좌중 114.7 · 중 121 · 우중 113.5 · 우 98.9 · 담장 4.3)', () => {
  const d = SAJIK_STADIUM_DIMENSIONS;
  assert.deepEqual([d.leftM, d.leftCenterM, d.centerM, d.rightCenterM, d.rightM, d.fenceHeightM], [100.6, 114.7, 121, 113.5, 98.9, 4.3]);
  // 사직 잔디 무늬: 파울 지역까지 중견수 방향 한 줄무늬 · 대비 뚜렷
  assert.equal(d.grassPattern, 'straight');
  assert.ok((d.grassContrast ?? 0) > 0 && (d.grassStripeM ?? 0) > 0);
  assert.ok((d.grassLift ?? 0) > 0, '잔디 조금 밝게');
});

t('원본 OBJ·MTL·텍스처가 변환 없이 배포 폴더에 있음 (MTL 참조 텍스처 존재)', () => {
  const obj = path.join(DIR, 'Busan Sajik Baseball Stadium.obj');
  const mtl = path.join(DIR, 'Busan Sajik Baseball Stadium.mtl');
  assert.ok(fs.existsSync(obj) && fs.statSync(obj).size > 20_000_000, 'OBJ');
  const refs = [...fs.readFileSync(mtl, 'utf8').matchAll(/map_Kd\s+(.+)/g)].map((m) => m[1].trim());
  assert.ok(refs.length > 40);
  // 원본 MTL 이 OOTP 실행 폴더를 가리키는 관중석 2개(seating_popularity2·3)만 없음 → 그 면 위에 3D 좌석 배치
  const missing = refs.filter((r) => !fs.existsSync(path.join(DIR, r)));
  assert.deepEqual(missing.map((r) => path.basename(r)).sort(), ['seating_popularity2.jpg', 'seating_popularity3.jpg']);
  for (const f of ['videoboard.png']) assert.ok(fs.existsSync(path.join(DIR, 'Busan Sajik Baseball Stadium_Textures', f)), f);
  // 기존 사직 모델은 사용자 요청으로 제거
  assert.ok(!fs.existsSync(path.join(ROOT, 'public/live3d/stadiums/lotte.glb')));
});

t('로더: OBJLoader·MTLLoader 직접 로드 · 최신 롯데 로고 · 관중석 3D 좌석 · 전광판 화면 연결 · 실패 시 대체 모델 없음', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/live3d/scene/StadiumShell.tsx'), 'utf8');
  assert.ok(src.includes('loaders/OBJLoader.js') && src.includes('loaders/MTLLoader.js'));
  assert.ok(src.includes("lotte_giants: '/logos/hd/LT.png'"));
  assert.ok(src.includes("seatSurfaces: { slope: ['Crowd_new_3'], flat: ['crowd_new_2'] }"));
  assert.ok(src.includes('function buildSeatRows'));
  // 더그아웃 지붕: 검정 바탕 · 흰 글씨 (로고 없음) / 원본 그라운드는 숨기지 않고 아래에 둬 빈틈 없음 · 게임 잔디·흙 사진
  assert.ok(src.includes("dugoutBanner: { material: 'Home_Dugout', text: 'BUSAN TITANS' }"));
  assert.ok(src.includes("ctx.fillStyle = '#0b0b0c';") && src.includes("ctx.fillStyle = '#ffffff';"));
  assert.ok(src.includes('m.position.y -= 0.08;') && src.includes('gm.polygonOffset = true;'));
  assert.ok(src.includes('Baseball_grass: { url: GRASS_TEXTURE_URLS.dark, tileM: 2.4 }'));
  assert.ok(src.includes("ledMaterial: 'videoboard'"));
  assert.ok(fs.existsSync(path.join(ROOT, 'public/logos/hd/LT.png')));
  assert.ok(src.includes('대체 모델을 만들지 않음'));
});

t('안개 날씨도 경기장 안은 뿌옇지 않음 (안개는 담장 너머 150m 부터, 그 밖의 날씨 ≥ 380m)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/live3d/Live3DStage.tsx'), 'utf8');
  const m = src.match(/const fogNear = dome \? 220 : mist \? (\d+) : weather === '소나기' \? (\d+) : (\d+);/);
  assert.ok(m, 'fogNear');
  assert.ok(Number(m![1]) >= 150 && Number(m![2]) >= 380 && Number(m![3]) >= 380);
  assert.ok(!/weather === '안개' \? 120/.test(src));
});

t('전광판 위 간판(부산 타이탄즈 T 엠블럼) · 외야 담장 광고판(사용자 제공 가상 광고)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/live3d/scene/StadiumShell.tsx'), 'utf8');
  assert.ok(src.includes("scoreboardCrown: { text: 'BUSAN TITANS' }") && src.includes('function buildScoreboardCrown'));
  assert.ok(src.includes("base + 'titans_emblem.png'"));
  assert.ok(fs.existsSync(path.join(DIR, 'titans_emblem.png')));
  assert.ok(src.includes('function buildFenceAds') && src.includes("hideMaterials: ['OutfieldAd1', 'OutfieldAd2']"));
  // 경기장 뒤 배경 사진: 투명 하늘 부분만 잘라 그림 (검은 벽 → 산·시가지 배경)
  assert.ok(src.includes("cutoutMaterials: ['skyline_day']") && src.includes('bm.transparent = true;'));
  // 외벽·바깥 바닥: 사용자 제공 외관 사진으로 재질 사진만 교체 (형상 그대로)
  for (const [mat, f] of [['Brick4_day', 'facade.jpg'], ['first_base_entrance', 'entrance_band.jpg'], ['FloorMasonry1_day', 'paving.jpg'], ['Blacktop_New', 'asphalt.jpg']]) {
    assert.ok(src.includes(`material: '${mat}', file: 'exterior/${f}'`), mat);
    assert.ok(fs.existsSync(path.join(DIR, 'exterior', f)), f);
  }
  // 경기장 뒤 배경: 사용자 제공 사직 주변 풍경 (하늘 투명)
  assert.ok(src.includes("{ material: 'skyline_day', file: 'exterior/skyline.webp'"));
  assert.ok(fs.existsSync(path.join(DIR, 'exterior', 'skyline.webp')));
  // 포수·심판 뒤 백스톱 담장에도 광고판
  assert.ok(src.includes("backstopMaterial: 'wall_padding2'") && src.includes('buildShellBackstop(model, o.fenceAds.backstopMaterial'));
  const boards = fs.readFileSync(path.join(ROOT, 'src/live3d/scene/backstopBoards.ts'), 'utf8');
  assert.ok(boards.includes("group.name = 'Backstop_Ads';"));
  // 가상 광고 14종 · 실제 기업 광고·스폰서 로고 시트 없음
  const vads = fs.readdirSync(path.join(DIR, 'fence_ads')).filter((f) => f.startsWith('vad_'));
  assert.equal(vads.length, 14);
  for (const f of vads) assert.ok(src.includes(`'${f}'`), f);
  assert.ok(!fs.readdirSync(path.join(DIR, 'fence_ads')).some((f) => f.startsWith('ad_')), '옛 실제 광고 파일 없음');
  assert.ok(!src.includes("logoSheet: 'ad_logos.jpg'"));
});

console.log(`sajikStadium20261217: ${passed} passed`);