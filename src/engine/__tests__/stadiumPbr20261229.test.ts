/**
 * 3D 경기장 잔디 설정·PBR 재질 검증 (표시 전용)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GRASS_PRESETS, grassPresetFor, mowUniform } from '../../live3d/grassPresets';
import { stadiumShellKey } from '../../live3d/scene/StadiumShell';
import { pbrUrl, type PbrChannel, type PbrSet } from '../../live3d/scene/pbrTextures';
import { surfaceOf } from '../../live3d/scene/shellPbr';

// 아홉 구장: 구장 ID 로 전용 설정이 자동으로 골라지고, 외야 무늬가 서로 다름
const parks: [string, string][] = [
  ['잠실야구장', 'LG'],
  ['고척스카이돔', '키움'],
  ['대전 한화생명 볼파크', '한화'],
  ['대구 삼성 라이온즈 파크', '삼성'],
  ['부산 사직야구장', '롯데'],
  ['광주 기아 챔피언스 필드', 'KIA'],
  ['인천 SSG 랜더스필드', 'SSG'],
  ['수원 KT 위즈파크', 'KT'],
  ['창원NC파크', 'NC'],
];
const looks = new Set<string>();
for (const [name, team] of parks) {
  for (const season of [2026, 2027, 2032]) {
    const key = stadiumShellKey(name, team, season);
    assert.ok(key, `${name} 구장 ID`);
    const p = grassPresetFor(key, name, team === '키움');
    assert.equal(p, GRASS_PRESETS[key!.replace('_alt', '')], `${name} ${season} 전용 설정`);
    if (season !== 2027) continue;
    looks.add(JSON.stringify(mowUniform(p.outfield)));
    for (const z of [p.outfield, p.infield]) assert.ok(z.contrast >= 0 && z.contrast <= 0.22 && z.width > 2 && z.width < 9, `${name} 과한 명암·폭`);
    // 형광색 방지: 초록이 가장 크되 채도는 자연 범위
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.color.slice(i, i + 2), 16));
    assert.ok(g > r && g > b && (g - Math.min(r, b)) / g < 0.6 && g < 150, `${name} 잔디 색`);
  }
}
assert.equal(looks.size, parks.length, '구장마다 다른 외야 무늬');
assert.ok(grassPresetFor('kiwoom', '고척', true).turf, '고척 = 인조잔디');
assert.equal(Object.values(GRASS_PRESETS).filter((p) => p.turf).length, 1, '나머지는 천연잔디');
assert.equal(grassPresetFor(null, '포항야구장', false), grassPresetFor(null, '포항야구장', false), '같은 구장은 같은 무늬');

// 텍스처 파일: 화질 단계마다 실제로 있음
const sets: PbrSet[] = ['grass', 'dirt', 'concrete', 'plastic', 'padding', 'metal', 'asphalt', 'rubber', 'print'];
for (const set of sets)
  for (const ch of ['c', 'n', 'orm'] as PbrChannel[]) {
    if (set === 'print' && ch === 'c') continue; // 인쇄물은 광고 그림이 색 맵
    for (const tier of ['low', 'medium', 'high'] as const) assert.ok(fs.existsSync(`public${pbrUrl(set, ch, tier)}`), pbrUrl(set, ch, tier));
  }

// 재질 이름 → 소재
const want: [string, boolean, string][] = [
  ['Concrete2_day', true, 'concrete'],
  ['MetalPanel2_day', true, 'metal'],
  ['wall_padding2', false, 'padding'],
  ['Foul_Pole_Yellow', false, 'pole'],
  ['Fencing_Chain_Link', true, 'net'],
  ['Glasswindows_day1', true, 'glass'],
  ['parkinglot_day', true, 'asphalt'],
  ['crowd_new_1', true, 'plastic'],
  ['videoboard', true, 'skip'],
  ['skyline_day', true, 'skip'],
  ['OutfieldAd3', true, 'print'],
];
for (const [n, m, k] of want) assert.equal(surfaceOf(n, m), k, n);

const shell = fs.readFileSync('src/live3d/scene/StadiumShell.tsx', 'utf8');
assert.ok(shell.includes('convertShellMaterials(model') && shell.includes('dropBuriedPlates(root)'), '구장 모델에 적용');
// 좌석 배치보다 먼저 회전 행렬을 갱신하면 좌석이 계단에서 벗어나 공중에 뜸
assert.ok(shell.indexOf('dropBuriedPlates(root);') > shell.indexOf('buildSeatRows(model, o.seatSurfaces'), '밑판 제거는 좌석 배치 뒤');
console.log('stadiumPbr20261229 OK');
