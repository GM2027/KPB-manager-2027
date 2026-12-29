/**
 * 구장 외부 경관 생성 검증 (표시 전용): 고정 씨앗 · 구장 침범 금지 · 화질별 물량
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boxGap, clearRadius, EXTERIOR_LIMITS, generateExterior, toPolar, type ExteriorTier } from '../../live3d/exterior/generate';
import { growTree } from '../../live3d/exterior/lsystem';
import { EXTERIOR_PRESETS, exteriorPresetFor } from '../../live3d/exterior/presets';
import { FACADES } from '../../live3d/scene/shellFacade';
import { stadiumShellKey } from '../../live3d/scene/StadiumShell';

const parks: [string, string][] = [['잠실야구장', 'LG'], ['고척스카이돔', '키움'], ['대전 한화생명 볼파크', '한화'], ['대구 삼성 라이온즈 파크', '삼성'], ['부산 사직야구장', '롯데'], ['광주 기아 챔피언스 필드', 'KIA'], ['인천 SSG 랜더스필드', 'SSG'], ['수원 KT 위즈파크', 'KT'], ['창원NC파크', 'NC']];
const looks = new Set<string>();
for (const [name, team] of parks) {
  const { id, preset } = exteriorPresetFor(stadiumShellKey(name, team, 2027), name);
  assert.ok(Object.values(EXTERIOR_PRESETS).includes(preset), `${name} 전용 경관`);
  const d = generateExterior(id, preset, 'medium');
  const { height: _h, hillAt: _a, ...same } = generateExterior(id, preset, 'medium');
  const { height, hillAt, ...first } = d;
  assert.deepEqual(first, same, `${name} 다시 열어도 같음`);
  looks.add(JSON.stringify(d.buildings.slice(0, 30)));

  const inside = (x: number, z: number, half: number) => {
    const [a, r] = toPolar(x, z);
    return r - half < clearRadius(preset, a);
  };
  for (const b of d.buildings) {
    assert.ok(!inside(b.x, b.z, Math.min(b.w, b.d) / 2), `${name} 건물이 구장 침범`);
    assert.ok([b.x, b.y, b.z, b.w, b.h, b.d].every(Number.isFinite), `${name} 건물 값`);
  }
  for (const t of d.trees) {
    assert.ok(!inside(t.x, t.z, 0), `${name} 나무가 구장 침범`);
    assert.ok(hillAt(t.x, t.z) <= 3, `${name} 산에는 나무를 세우지 않음`);
  }
  // 간격: 건물끼리 · 건물과 큰길 · 나무와 건물이 겹치지 않음
  const main = d.buildings.filter((b) => b.kind !== 3);
  for (const [i, b] of main.entries()) for (const o of main.slice(i + 1)) if (Math.hypot(b.x - o.x, b.z - o.z) < 60) assert.ok(boxGap(b, o.x, o.z) > Math.min(o.w, o.d) / 2, `${name} 건물끼리 겹침`);
  for (const b of main) for (const r of d.roads) for (const [x, , z] of r.pts) assert.ok(boxGap(b, x, z) > r.width / 2, `${name} 건물이 ${r.kind} 위에 있음`);
  for (const t of d.trees) for (const b of main) if (Math.abs(b.x - t.x) < 40 && Math.abs(b.z - t.z) < 40) assert.ok(boxGap(b, t.x, t.z) > 0, `${name} 나무가 건물 안에 있음`);
  for (const l of d.landmarks) assert.ok(!inside(l.x, l.z, Math.min(l.mark.size[0], l.mark.size[1]) / 2), `${name} ${l.mark.kind} 구장 침범`);
  assert.ok(main.length > 250 && d.trees.length > 500, `${name} 물량 ${main.length} ${d.trees.length}`);
  assert.ok(d.roads.some((r) => r.pts.length > 20), `${name} 도로`);
  for (const r of d.roads)
    for (const [x, , z] of r.pts) {
      assert.ok(!inside(x, z, r.width / 2), `${name} ${r.kind} 가 구장 침범`);
      assert.ok(hillAt(x, z) <= 5, `${name} 도로가 산을 오름`);
    }
  // 경기장 안과 바로 둘레는 평지
  for (let a = 0; a < 360; a += 15) assert.equal(hillAt(Math.sin(a) * 200, -40 - Math.cos(a) * 200), 0, `${name} 구장 둘레 평지`);
  assert.ok(Number.isFinite(height(0, 0)));
  for (const tier of ['low', 'high'] as ExteriorTier[]) {
    const t = generateExterior(id, preset, tier);
    const lim = EXTERIOR_LIMITS[tier];
    assert.ok(t.trees.length <= lim.trees && t.lamps.length <= lim.lamps && t.cars.length <= lim.cars, `${name} ${tier} 물량`);
    assert.ok(t.trees.filter((v) => v.near).length <= lim.nearTrees);
  }
}
assert.equal(looks.size, parks.length, '구장마다 다른 경관');

for (const sp of ['pine', 'zelkova', 'ginkgo'] as const) {
  const t = growTree(sp);
  assert.ok(t.branches.length > 20 && t.leaves.length > 20, `${sp} L-System`);
}

// 외벽·지붕: 모든 구장 모델에 마감이 있음 · 원본 배경 판과 검은 바깥 바닥은 표시하지 않음
const shell = fs.readFileSync('src/live3d/scene/StadiumShell.tsx', 'utf8');
for (const [, dir] of shell.matchAll(/^\s+dir: '([a-z_]+_original)'/gm)) assert.ok(FACADES[dir], `${dir} 외벽`);
assert.ok(FACADES.sajik_original.roofOnly, '사직: 사용자 제공 외벽 사진 유지');
assert.ok(shell.includes("'skyline_day']") && shell.includes('dropOuterGround(root,'));
console.log('exterior20261229 OK');
