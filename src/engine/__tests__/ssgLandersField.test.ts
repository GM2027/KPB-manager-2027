/**
 * 인천 SSG 랜더스필드 3D 구장 — 자동 선택 · 규격 · GLB 파일 · 빅보드 화면 점검 (표시 전용 기능)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isBigboardShell, isNativeShell, stadiumShellKey } from '../../live3d/scene/StadiumShell';
import { SSG_LANDERS_FIELD_DIMENSIONS } from '../../live3d/fieldGeometry';
import { KBO_TEAMS } from '../../data/kboTeams';

const ROOT = process.cwd();
const PUB = path.join(ROOT, 'public/live3d/stadiums');
let passed = 0;
const t = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

const SSG_STADIUM = (KBO_TEAMS as Record<string, { stadium?: string }>)['SSG']?.stadium ?? '';

t('SSG 홈 구장 이름 → 랜더스필드 모델 자동 선택 (2027 포함)', () => {
  assert.ok(SSG_STADIUM.length > 0, `SSG stadium name: ${SSG_STADIUM}`);
  for (const season of [2026, 2027, 2030, undefined]) assert.equal(stadiumShellKey(SSG_STADIUM, 'SSG', season), 'ssg_landers');
  assert.equal(stadiumShellKey('인천 SSG 랜더스필드', 'SSG', 2027), 'ssg_landers');
  assert.equal(stadiumShellKey('문학야구장', 'SSG', 2027), 'ssg_landers');
  assert.ok(isNativeShell('ssg_landers'));
  assert.ok(isBigboardShell('ssg_landers'));
  assert.ok(!isBigboardShell('jamsil_lg'));
  // 다른 구장 키는 그대로
  assert.equal(stadiumShellKey('광주-기아 챔피언스 필드', 'KIA', 2027), 'kia');
});

t('표시 규격: 문학 원본 OBJ 실측 좌 99 · 좌중 111.5 · 중앙 118 · 우중 111 · 우 98 · 담장 2.44m', () => {
  const d = SSG_LANDERS_FIELD_DIMENSIONS;
  assert.deepEqual([d.leftM, d.leftCenterM, d.centerM, d.rightCenterM, d.rightM, d.fenceHeightM], [99.0, 111.5, 118.0, 111.0, 98.0, 2.44]);
});

function glbJson(file: string) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'glTF');
  const len = b.readUInt32LE(12);
  return JSON.parse(b.toString('utf8', 20, 20 + len)) as { materials?: { name?: string; alphaMode?: string }[]; nodes?: { name?: string }[] };
}

t('GLB 3개 (LOD 0·1·2): 빅보드 LED·프레임·지붕 막·그린존·바비큐존 포함, 원거리 배경은 알파 컷아웃', () => {
  for (const f of ['ssg_landers_field', 'ssg_landers_field_lod1', 'ssg_landers_field_lod2']) {
    const p = path.join(PUB, `${f}.glb`);
    assert.ok(fs.existsSync(p), p);
    const j = glbJson(p);
    const nodes = new Set((j.nodes ?? []).map((n) => n.name));
    for (const n of ['LED_Main', 'LED_Main_Frame', 'Decal_Logo', 'Fence', 'Batters_Eye']) assert.ok(nodes.has(n), `${f}: ${n}`);
    const names = [...nodes].join(' ');
    for (const k of ['Roof_Membrane_', 'GreenZone_Slope_', 'BBQ_Terrace_', 'PartyDeck_']) assert.ok(names.includes(k), `${f}: ${k}`);
    const mats = j.materials ?? [];
    const city = mats.find((m) => m.name === 'City_Backdrop');
    if (city) assert.equal(city.alphaMode, 'MASK', `${f}: City_Backdrop alphaMode`);
    const frame = mats.find((m) => m.name === 'Scoreboard_Frame_Photo');
    assert.ok(frame, `${f}: frame material`);
    assert.equal(frame!.alphaMode, 'MASK');
  }
  // 기존 사용자 제공 'ssg' 모델 파일은 삭제하지 않음
  assert.ok(fs.existsSync(path.join(PUB, 'ssg.glb')));
});

t('사용자 이미지 기록: 광고는 모두 official_sponsor=false', () => {
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'blender/ssg_landers_field/textures/user_images.json'), 'utf8')) as {
    ads: { official_sponsor: boolean }[];
  };
  assert.ok(j.ads.length >= 20);
  assert.ok(j.ads.every((a) => a.official_sponsor === false));
});

console.log(`ssgLandersField: ${passed} passed`);
