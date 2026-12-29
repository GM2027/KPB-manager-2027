/**
 * 고척 돔 지붕·외피와 구장 시설 보충 검증 (표시 전용 — 경기 결과와 무관)
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildGocheokDome, DomeSkin, readRims } from '../../live3d/scene/gocheokDome';
import { buildDeckRibbon, buildLightTowers, trimRoof } from '../../live3d/scene/standExtras';
import { buildShellBackstop } from '../../live3d/scene/backstopBoards';
import { computeShot } from '../../live3d/scene/BallAndCamera';

/** 원본 지붕 띠와 비슷한 고리: 안쪽 위(반지름 56, y 47.2) → 바깥 아래(75~118, y 31.8) */
function band(): THREE.Mesh {
  const pos: number[] = [];
  const C = [-2.5, -66.4];
  const p = (d: number, r: number, y: number) => [C[0] + Math.sin((d * Math.PI) / 180) * r, y, C[1] - Math.cos((d * Math.PI) / 180) * r];
  const er = (d: number) => 96 - 20 * Math.cos((d * Math.PI) / 180) + 4 * Math.sin((d * Math.PI) / 30);
  for (let d = 0; d < 360; d += 6) {
    const [a, b, c, e] = [p(d, 56, 47.2), p(d + 6, 56, 47.2), p(d + 6, er(d + 6), 31.8), p(d, er(d), 31.8)];
    pos.push(...a, ...b, ...c, ...a, ...c, ...e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }));
}

// 1) 빈 값 없음 · 좌석으로 잘못 읽히는 인스턴스 없음 · 화면 둘
const src = band();
const dome = buildGocheokDome(src);
dome.updateMatrixWorld(true);
const v = new THREE.Vector3();
let screens = 0;
let tri = 0;
const all: THREE.Mesh[] = [];
dome.traverse((o) => {
  const m = o as THREE.Mesh;
  if (!m.isMesh) return;
  assert.ok(!(m as THREE.InstancedMesh).isInstancedMesh, `${m.name} 인스턴스 아님`);
  all.push(m);
  if (/^Side_Screen_[LR]$/.test(m.name)) screens++;
  const P = m.geometry.getAttribute('position');
  tri += (m.geometry.index?.count ?? P.count) / 3;
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    assert.ok(Number.isFinite(v.x + v.y + v.z), `${m.name} 좌표`);
    // 그라운드 위 낮은 곳(타구·카메라가 다니는 자리)을 침범하지 않음
    if (Math.hypot(v.x, v.z) < 60 && v.z < 0) assert.ok(v.y > 24, `${m.name} 그라운드 침범 (${v.x.toFixed(0)}, ${v.y.toFixed(1)}, ${v.z.toFixed(0)})`);
  }
  (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => (x.side = THREE.DoubleSide));
});
assert.equal(screens, 2);
assert.ok(tri < 60000, `삼각형 ${tri}`);
console.log(`  ✓ 돔 좌표 정상 · 화면 2개 · 삼각형 ${tri}`);

// 2) 지붕이 닫혀 있음: 그라운드에서 위·옆 어느 쪽으로 봐도 막힘
const ray = new THREE.Raycaster();
for (let d = 0; d < 360; d += 7)
  for (const up of [0.05, 0.2, 0.5, 1, 2, 6]) {
    const a = (d * Math.PI) / 180;
    ray.set(new THREE.Vector3(-2.5, 12, -66.4), new THREE.Vector3(Math.sin(a), up, -Math.cos(a)).normalize());
    assert.ok(ray.intersectObjects(all, false).length > 0, `방위 ${d} 기울기 ${up} 뚫림`);
  }
console.log('  ✓ 지붕·벽에 뚫린 곳 없음');

// 3) 외피는 원본 지붕 띠보다 바깥 (띠가 뚫고 나오지 않음)
const { rim, eave } = readRims(src);
const skin = new DomeSkin(rim, eave);
for (let d = 0; d < 360; d += 5) {
  assert.ok(skin.wide(d) > eave.radius(d) + 5, `방위 ${d} 외피 너비`);
  const b = skin.bottom(d);
  assert.ok(b > 6 && b < 14, `방위 ${d} 아랫단 ${b}`);
  // 처마 높이에서 외피 반지름 > 처마 반지름
  for (let k = 0; k < 100; k++) {
    const p = skin.at(d, k / 100);
    if (Math.abs(p[1] - eave.y) < 0.5) assert.ok(Math.hypot(p[0] - rim.center[0], p[2] - rim.center[1]) > eave.radius(d), `방위 ${d} 처마 노출`);
  }
}
console.log('  ✓ 외피가 원본 지붕을 감쌈');

// 4) 전경 카메라는 돔 안에 머무름
const shot = computeShot('aerial', { ball: null, actor: null, batterX: 0, dome: true });
assert.ok(shot.pos[1] < 36 && Math.hypot(shot.pos[0], shot.pos[2]) < 60);
assert.ok(computeShot('aerial', { ball: null, actor: null, batterX: 0 }).pos[1] > shot.pos[1]);
console.log('  ✓ 돔 전경 카메라');

// 5) 조명탑 · 지붕 걷어내기 · 띠 전광판
const towers = buildLightTowers([{ deg: 120, r: 80, y0: 33, y1: 53 }]);
const box = new THREE.Box3().setFromObject(towers);
assert.ok(box.min.y >= 32.9 && box.max.y > 52 && box.max.y < 56);
assert.ok(box.min.x > 50 && box.min.z > 25, '1루 뒤쪽');

const roof = band();
(roof.material as THREE.Material).name = 'roof';
const before = roof.geometry;
const n = trimRoof(roof, { materials: ['roof'], deg: 90, y: 20 });
assert.ok(n > 0 && n < 120);
assert.equal(roof.geometry.index!.count / 3 + n, 120);
assert.equal(before.index, null, '원본 형상은 그대로');
assert.equal(trimRoof(roof, { materials: ['다른 재질'], deg: 180, y: 0 }), 0);

const wall = new THREE.Mesh(new THREE.CylinderGeometry(70, 70, 4, 60, 1, true), new THREE.MeshStandardMaterial({ name: 'banner1' }));
wall.position.y = 18;
wall.updateMatrixWorld(true);
const ribbon = buildDeckRibbon(wall, { material: 'banner1', y: 18.8, h: 1.5, from: 90, to: 270 }, '시험', '#123456')!;
const rb = new THREE.Box3().setFromObject(ribbon);
assert.ok(Math.abs(rb.min.y - 18.05) < 0.01 && Math.abs(rb.max.y - 19.55) < 0.01);
assert.ok(rb.min.z > -10.5 && rb.max.z < 70, '벽 앞');
assert.equal((wall.material as THREE.Material).side, THREE.FrontSide, '재질 상태 복구');
assert.equal(buildDeckRibbon(wall, { material: '없음', y: 18, h: 1, from: 0, to: 90 }, '', '#000'), null);
console.log('  ✓ 조명탑 · 지붕 · 띠 전광판');

// 6) 포수 뒤 광고: 벽이 가까운 구장(11m)도 빠짐없이 · 벽 앞 · 홈 바로 뒤가 가운데 · 왼쪽에서 오른쪽으로 읽힘
for (const [r, rot] of [[11, 45], [13, 0], [23, 45]] as const) {
  const holder = new THREE.Group();
  const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.4, 90, 1, true), new THREE.MeshStandardMaterial({ name: 'pad' }));
  w.position.y = 0.7;
  holder.add(w);
  const b = buildShellBackstop(holder, 'pad', rot, { wall: '#112233', panels: 2, w: 4.44, h: 1.5 })!;
  assert.ok(b, `반지름 ${r}`);
  const g = new THREE.Group();
  g.rotation.y = (rot * Math.PI) / 180;
  g.add(b);
  g.updateMatrixWorld(true);
  const led = b.getObjectByName('Backstop_Led') as THREE.Mesh;
  const bx = new THREE.Box3().setFromObject(led, true);
  assert.ok(Math.abs(bx.min.x + bx.max.x) < 0.8, '홈 바로 뒤');
  assert.ok(bx.max.z < r && bx.min.z > r * 0.8, '벽 앞');
  assert.ok(bx.max.y < 1.7 && bx.max.x - bx.min.x > 7.5);
  const P = led.geometry.getAttribute('position');
  const q = new THREE.Vector3();
  const xs = [0, P.count - 1].map((i) => q.fromBufferAttribute(P, i).applyMatrix4(led.matrixWorld).x);
  assert.ok(xs[0] > xs[1], '그라운드에서 볼 때 왼쪽부터');
  const V = led.geometry.getAttribute('uv');
  assert.ok(Math.abs(V.getY(0) - V.getY(V.count - 2)) >= 1, '판마다 다른 광고');
  b.traverse((o) => assert.ok(!(o as THREE.InstancedMesh).isInstancedMesh));
  assert.equal((w.material as THREE.Material).side, THREE.FrontSide);
}
assert.equal(buildShellBackstop(new THREE.Group(), 'pad', 0, { wall: '#000', panels: 1, w: 4, h: 1 }), null);
console.log('  ✓ 포수 뒤 광고');
console.log('고척 돔·시설 보충 테스트 통과');
