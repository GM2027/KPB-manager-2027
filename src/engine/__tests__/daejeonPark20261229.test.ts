/**
 * 대전 새 야구장 모델 · 외야 담장 글자 광고 검증 (표시 전용 — 경기 결과와 무관)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createNewCareer } from '../../data/newGameTemplate';
import { LiveBaseballGame } from '../liveGameEngine';
import { prepareLiveUserGame, simulateNextRegularGame } from '../simulator';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import { planPlayback } from '../../live3d/playbackPlanner';
import { boundaryRadius, fenceDistanceAt, HANWHA_BALLPARK_DIMENSIONS as D } from '../../live3d/fieldGeometry';
import { EXTERIOR_PRESETS } from '../../live3d/exterior/presets';
import { buildDaejeonPark, DAEJEON, daejeonWall, fencePath } from '../../live3d/scene/daejeonPark';
import { buildFenceLetters } from '../../live3d/scene/fenceLettering';
import { stadiumShellKey } from '../../live3d/scene/StadiumShell';
import type { Live3DSnapshot } from '../../live3d/types';

// 1) 연결: 한화 홈은 새 구장, 예전 모델 파일은 그대로 보관
assert.equal(stadiumShellKey('대전 호크스 스타디움', '한화'), 'hanwha');
assert.ok(fs.existsSync('public/live3d/stadiums/daejeon_original/Daejon Hanbat Baseball Stadium.obj'), '예전 한밭 모델 보관');
assert.deepEqual([D.leftM, D.leftCenterM, D.centerM, D.rightCenterM, D.rightM], [99, 115, 122, 112, 95]);
assert.deepEqual([...D.wallM!], daejeonWall(D), '담장 거리표 = 모델 담장');
assert.equal(DAEJEON.glassH, 8);
assert.equal(DAEJEON.glassLen, 32);
assert.deepEqual([DAEJEON.pool.length, DAEJEON.pool.width, DAEJEON.pool.depth], [15, 5, 1.5]);
console.log('  ✓ 새 구장 연결 · 공개 제원과 일치');

// 2) 모델: 빈 값 없음 · 그라운드 침범 없음 · 바깥 경관과 겹치지 않음
const v = new THREE.Vector3();
const m4 = new THREE.Matrix4();
for (const lod of [0, 1, 2]) {
  const park = buildDaejeonPark({ dims: D, lod, seat: new THREE.BoxGeometry(), ads: [new THREE.Texture()], clubName: '시험', clubLogo: null });
  park.updateMatrixWorld(true);
  let seats = 0;
  let led = 0;
  let tri = 0;
  const inField = (allow: number) => {
    const r = Math.hypot(v.x, v.z);
    const phi = (Math.atan2(v.x, -v.z) * 180) / Math.PI;
    return Math.abs(phi) <= 45 ? fenceDistanceAt(D, phi) - r > allow : false;
  };
  park.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    if (o.name === 'LED_Main') led++;
    if (mesh.isInstancedMesh) {
      seats += mesh.count;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m4);
        v.setFromMatrixPosition(m4);
        assert.ok(!inField(0), '좌석이 페어 지역 안에 있음');
        const phi = (Math.atan2(v.x, -v.z) * 180) / Math.PI;
        // 모퉁이를 둥글린 곳은 원래 경계보다 안쪽까지 관중석이 나옴
        assert.ok(Math.hypot(v.x, v.z) > boundaryRadius(D, phi) - 9, '좌석이 파울 지역 안에 있음');
      }
      return;
    }
    tri += mesh.geometry.index ? mesh.geometry.index.count / 3 : 0;
    const P = mesh.geometry.getAttribute('position');
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld);
      assert.ok(Number.isFinite(v.x + v.y + v.z), `${o.name} 좌표`);
      // 담장 거리표는 4° 간격이라 꼭짓점 부근에서 1.5m 까지 차이
      if (v.y > 0.1) assert.ok(!inField(1.6), `${o.name} 가 그라운드로 나옴 ${v.toArray().map((x) => x.toFixed(1))}`);
      const a = (Math.atan2(v.x, -(v.z + 40)) * 180) / Math.PI;
      assert.ok(Math.hypot(v.x, v.z + 40) <= EXTERIOR_PRESETS.hanwha.clear[Math.round((a + 360) / 15) % 24], '바깥 경관과 겹침');
    }
  });
  assert.equal(led, 1, '전광판 화면 하나');
  // 사진 배치: 전광판·조명탑 광고 · 구장 이름 · 구단 글씨 · 축포 조형물 · 잔디 위 깔개 광고
  for (const n of ['DJ_panels', 'DJ_parkname', 'DJ_script', 'DJ_spark0', 'DJ_ground_ad']) assert.ok(park.getObjectByName(n), n);
  assert.ok(lod === 2 ? seats === 0 : seats > 14000 && seats < 21000, `좌석 ${seats}`);
  assert.ok(tri < 120000, `삼각형 ${tri}`);
}
console.log('  ✓ 화질 3단계 모두 그라운드·바깥 경관과 겹치지 않음');

// 3) 글자 광고: 배경막 구간은 비움 · 담장 안에만
{
  const f = fencePath(D);
  const at = (s: number) => ({ ...f.at(s), top: 2.4 });
  const g = buildFenceLetters(at, f.length, { wall: '#000', gap: 3, y0: 0.7, h: 1.1 }, [[60, 80]]).geometry.getAttribute('position');
  assert.ok(g.count > 40);
  for (let i = 0; i < g.count; i++) {
    v.fromBufferAttribute(g, i);
    assert.ok(v.y > 0 && v.y < 2.4);
    let best = 0;
    let d = 1e9;
    for (let s = 0; s <= f.length; s += 0.5) {
      const q = f.at(s);
      const e = Math.hypot(q.x - v.x, q.z - v.z);
      if (e < d) [d, best] = [e, s];
    }
    assert.ok(best <= 60.6 || best >= 79.4, `비울 구간에 글자 ${best}`);
  }
}
const shell = fs.readFileSync('src/live3d/scene/StadiumShell.tsx', 'utf8');
assert.equal(shell.match(/letters: \{ wall:/g)?.length, 9, '9개 모델 모두 담장 글자 광고');
console.log('  ✓ 담장 글자 광고 배치');

// 4) 홈런 공이 8m 유리벽을 뚫지 않음
let career = createNewCareer({ teamId: '한화' as never, gmName: '대전', seed: 77 });
career.phase = 'REGULAR_SEASON';
let prepared = prepareLiveUserGame(career);
for (let i = 0; i < 12 && prepared?.input.homeTeam !== '한화'; i++) {
  career = simulateNextRegularGame(career).nextCareer;
  prepared = prepareLiveUserGame(career);
}
assert.equal(prepared?.input.homeTeam, '한화', '한화 홈 경기');
const g = new LiveBaseballGame(prepared!.input, career.playerTeamId, 5);
g.autoManageUser = true;
const ctx = { stadiumName: prepared!.ctx.stadiumName, date: prepared!.ctx.date };
let prev: Live3DSnapshot = buildLive3DSnapshot(g, ctx);
assert.equal(prev.stadium.dims, D, '한화 홈 = 새 구장 규격');
let homers = 0;
let guard = 0;
while (!g.isFinal && guard++ < 20000) {
  g.advance();
  const next = buildLive3DSnapshot(g, ctx);
  const bb = next.lastPlay?.battedBall;
  if (bb && next.lastPlay !== prev.lastPlay && ['fly', 'line'].includes(bb.kind)) {
    for (const sprayDeg of [27, 33, 39, 43])
      for (const distanceM of [98, 106, 118, 130])
        for (const launchDeg of [18, 27, 38]) {
          const hr = { ...next, lastPlay: { ...next.lastPlay!, battedBall: { ...bb, outcome: 'hr' as const, kind: 'fly' as const, sprayDeg, distanceM, launchDeg } } };
          const script = planPlayback({ prev, next: hr });
          if (script?.battedBall?.outcome !== 'hr') continue;
          homers++;
          for (let i = 1; i < script.ball.length; i++) {
            const [a, b] = [script.ball[i - 1].pos, script.ball[i].pos];
            const out = (p: readonly number[]) => Math.hypot(p[0], p[2]) - fenceDistanceAt(D, (Math.atan2(p[0], -p[2]) * 180) / Math.PI);
            if (out(a) < 0 && out(b) >= 0) assert.ok(Math.min(a[1], b[1]) > DAEJEON.glassH + 0.3, `담장 통과 높이 ${a[1].toFixed(1)}m (${sprayDeg}° ${distanceM}m ${launchDeg}°)`);
          }
        }
  }
  prev = next;
}
assert.ok(homers > 200, `홈런 ${homers}`);
console.log(`  ✓ 우측 홈런 ${homers}건 모두 8m 벽 위로 넘어감`);
console.log('daejeonPark20261229.test passed');
