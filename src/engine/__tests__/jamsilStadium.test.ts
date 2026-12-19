/**
 * 잠실 3D 구장 (LG·두산 공용 + 2027~2031 대체 구장) — 자동 선택·테마 분리·파일 점검
 * 표시 전용 기능: 경기 결과·저장 데이터와 무관함을 함께 확인
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stadiumShellKey } from '../../live3d/scene/StadiumShell';
import { JAMSIL_ALT_2027_DIMENSIONS, JAMSIL_DIMENSIONS, isJamsilAltParkSeason } from '../../live3d/fieldGeometry';
import { KBO_TEAMS } from '../../data/kboTeams';
import { stadiumNameForShellMatch } from '../../live3d/stadiumAlias';

const ROOT = process.cwd();
const PUB = path.join(ROOT, 'public/live3d/stadiums');
let passed = 0;
const t = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

const JAMSIL = (KBO_TEAMS as Record<string, { stadium?: string }>)['LG']?.stadium ?? '서울종합운동장 야구장 (잠실)';

t('잠실 구장 이름이 LG·두산 공통', () => {
  assert.ok(stadiumNameForShellMatch(JAMSIL).includes('잠실'));
  assert.equal((KBO_TEAMS as Record<string, { stadium?: string }>)['두산']?.stadium, JAMSIL);
});

t('홈팀·시즌별 모델 자동 선택', () => {
  assert.equal(stadiumShellKey(JAMSIL, 'LG', 2026), 'jamsil_lg');
  assert.equal(stadiumShellKey(JAMSIL, '두산', 2026), 'jamsil_doosan');
  assert.equal(stadiumShellKey(JAMSIL, 'LG', 2027), 'jamsil_alt_lg');
  assert.equal(stadiumShellKey(JAMSIL, '두산', 2031), 'jamsil_alt_doosan');
  assert.equal(stadiumShellKey(JAMSIL, '두산', 2032), 'jamsil_doosan');
  assert.equal(stadiumShellKey(JAMSIL, 'LG'), 'jamsil_lg');
  // 다른 구장 키는 그대로
  assert.equal(stadiumShellKey('광주-기아 챔피언스 필드', 'KIA', 2027), 'kia');
  assert.equal(stadiumShellKey('대구 삼성 라이온즈 파크', '삼성', 2027), 'samsung');
});

t('대체 구장 기간 = 2027~2031 시즌', () => {
  assert.equal(isJamsilAltParkSeason(2026), false);
  assert.equal(isJamsilAltParkSeason(2027), true);
  assert.equal(isJamsilAltParkSeason(2031), true);
  assert.equal(isJamsilAltParkSeason(2032), false);
  assert.equal(isJamsilAltParkSeason(undefined), false);
});

t('표시 규격: 잠실 원본 OBJ 실측 좌 99.8·중앙 116.8·우 93.2 / 대체 구장 좌우 95·중앙 124', () => {
  assert.deepEqual([JAMSIL_DIMENSIONS.leftM, JAMSIL_DIMENSIONS.centerM, JAMSIL_DIMENSIONS.rightM], [99.8, 116.8, 93.2]);
  assert.deepEqual([JAMSIL_ALT_2027_DIMENSIONS.leftM, JAMSIL_ALT_2027_DIMENSIONS.centerM, JAMSIL_ALT_2027_DIMENSIONS.rightM], [95, 124, 95]);
});

function glbJson(file: string) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'glTF');
  const len = b.readUInt32LE(12);
  return JSON.parse(b.toString('utf8', 20, 20 + len)) as { materials?: { name?: string }[]; nodes?: { name?: string }[] };
}

t('GLB 6개 (기존·대체 × LOD 3단계): 테마 재질·전광판 메시 포함', () => {
  for (const base of ['jamsil_stadium', 'jamsil_alt_2027']) {
    for (const sfx of ['', '_lod1', '_lod2']) {
      const f = path.join(PUB, `${base}${sfx}.glb`);
      assert.ok(fs.existsSync(f), f);
      const j = glbJson(f);
      const mats = new Set((j.materials ?? []).map((m) => m.name));
      for (const m of ['Theme_Ads', 'Theme_Logo', 'Theme_GroundLogo', 'Theme_TowerAd_L', 'Theme_TowerAd_R', 'Theme_Primary']) assert.ok(mats.has(m), `${base}${sfx}: ${m}`);
      assert.ok((j.nodes ?? []).some((n) => n.name === 'LED_Main'), `${base}${sfx}: LED_Main`);
    }
  }
});

t('LG·두산 테마 분리 (서로의 이미지를 쓰지 않음)', () => {
  for (const id of ['lg', 'doosan'] as const) {
    const th = JSON.parse(fs.readFileSync(path.join(PUB, 'jamsil_theme', `${id}_stadium_theme.json`), 'utf8'));
    // 가상 리그: GLB 에 구워진 옛 LG 이미지 대신 두 테마 모두 실행 중 교체 (GLB 원본 그대로)
    assert.equal(th.baked_into_glb, false);
    for (const rel of Object.values(th.textures as Record<string, string>)) {
      assert.ok(rel.startsWith(`${id}/`), `${id}: ${rel}`);
      assert.ok(fs.existsSync(path.join(PUB, 'jamsil_theme', rel)), rel);
    }
    const other = id === 'lg' ? 'doosan/' : 'lg/';
    for (const slot of th.ad_atlas.slots as string[]) assert.ok(!slot.startsWith(other), `${id} 아틀라스에 ${slot}`);
    for (const ad of th.ads as { official_sponsor: boolean }[]) assert.equal(ad.official_sponsor, false);
  }
});

console.log(`jamsilStadium: ${passed} passed`);
