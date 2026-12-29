/**
 * 외야수·타구가 3D 구장 모델의 실제 담장을 뚫지 않는지 검증 (표시 전용 — 경기 결과와 무관)
 * 구장 모델에서 잰 담장 거리(wallM)로 9개 구장 모두 같은 타구를 재생해 본다.
 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { LiveBaseballGame } from '../liveGameEngine';
import { prepareLiveUserGame, simulateNextRegularGame } from '../simulator';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import { ballCrossesFence, planPlayback } from '../../live3d/playbackPlanner';
import {
  CHANGWON_PARK_DIMENSIONS,
  fenceDistanceAt,
  GOCHEOK_SKYDOME_DIMENSIONS,
  HANWHA_BALLPARK_DIMENSIONS,
  JAMSIL_DIMENSIONS,
  KIA_CHAMPIONS_FIELD_DIMENSIONS,
  KT_WIZ_PARK_DIMENSIONS,
  SAJIK_STADIUM_DIMENSIONS,
  SAMSUNG_LIONS_PARK_DIMENSIONS,
  SSG_LANDERS_FIELD_DIMENSIONS,
  type FieldDimensions,
} from '../../live3d/fieldGeometry';
import type { Live3DSnapshot } from '../../live3d/types';

const PARKS: Record<string, FieldDimensions> = {
  잠실: JAMSIL_DIMENSIONS,
  고척: GOCHEOK_SKYDOME_DIMENSIONS,
  대전: HANWHA_BALLPARK_DIMENSIONS,
  대구: SAMSUNG_LIONS_PARK_DIMENSIONS,
  사직: SAJIK_STADIUM_DIMENSIONS,
  광주: KIA_CHAMPIONS_FIELD_DIMENSIONS,
  인천: SSG_LANDERS_FIELD_DIMENSIONS,
  수원: KT_WIZ_PARK_DIMENSIONS,
  창원: CHANGWON_PARK_DIMENSIONS,
};

for (const [name, d] of Object.entries(PARKS)) {
  assert.equal(d.wallM?.length, 23, `${name} 담장 측정값 23개`);
  for (let a = -45; a <= 45; a += 0.5) {
    const r = fenceDistanceAt(d, a);
    assert.ok(r > 88 && r < 125, `${name} ${a}° 담장 ${r}`);
  }
}
// 창원: 표준 규격(좌중간 114m)이 아니라 모델 담장(약 103m)
assert.ok(Math.abs(fenceDistanceAt(CHANGWON_PARK_DIMENSIONS, -24) - 103) < 0.01);

let career = createNewCareer({ teamId: 'NC' as never, gmName: '담장', seed: 77 });
career.phase = 'REGULAR_SEASON';
let prepared = prepareLiveUserGame(career);
for (let i = 0; i < 12; i++) {
  if (prepared && prepared.input.homeTeam === 'NC') break;
  career = simulateNextRegularGame(career).nextCareer;
  prepared = prepareLiveUserGame(career);
}
assert.ok(prepared, '경기 준비');
const ctx = { stadiumName: prepared!.ctx.stadiumName, date: prepared!.ctx.date };
let checked = 0;
let deep = 0;
for (const seed of [11, 12, 13]) {
  const g = new LiveBaseballGame(prepared!.input, career.playerTeamId, seed);
  g.autoManageUser = true;
  let prev: Live3DSnapshot = buildLive3DSnapshot(g, ctx);
  if (prepared!.input.homeTeam === 'NC') assert.equal(prev.stadium.dims, CHANGWON_PARK_DIMENSIONS, 'NC 홈 = 창원 실측 규격');
  let guard = 0;
  while (!g.isFinal && guard++ < 20000) {
    g.advance();
    const next = buildLive3DSnapshot(g, ctx);
    for (const [park, dims] of Object.entries(PARKS)) {
      const script = planPlayback({ prev: { ...prev, stadium: { ...prev.stadium, dims } }, next: { ...next, stadium: { ...next.stadium, dims } } });
      if (!script?.battedBall) continue;
      if (script.battedBall.outcome !== 'hr') assert.equal(ballCrossesFence(script, dims, 0), false, `${park}: 타구가 담장 안`);
      for (const a of script.actors) {
        if (!a.actorId.startsWith('F:')) continue;
        const keys = a.keys.filter((k) => k.pos);
        for (let i = 0; i < keys.length; i++) {
          const p = keys[i].pos!;
          const q = keys[i + 1]?.pos ?? p;
          for (let u = 0; u <= 1; u += 0.1) {
            const x = p[0] + (q[0] - p[0]) * u;
            const z = p[2] + (q[2] - p[2]) * u;
            const deg = (Math.atan2(x, -z) * 180) / Math.PI;
            if (Math.abs(deg) > 45) continue;
            const gap = fenceDistanceAt(dims, deg) - Math.hypot(x, z);
            if (gap < 8) deep += 1;
            assert.ok(gap >= 1.2, `${park}: ${a.actorId} 가 담장에서 ${gap.toFixed(2)}m (${script.battedBall.outcome})`);
          }
        }
      }
      checked += 1;
    }
    prev = next;
  }
}
assert.ok(checked > 500 && deep > 20, `검사 ${checked} · 담장 앞 ${deep}`);
console.log(`  ✓ 9개 구장 타구 ${checked}건 — 담장 앞 장면 ${deep} 지점 모두 담장 안쪽`);
console.log('outfieldWall20261229.test passed');
