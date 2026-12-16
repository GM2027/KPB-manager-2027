/**
 * 3D 중계 연출 보정 (표시 전용)
 * 1) 땅볼 안타: 공이 내야수 코앞(3m 이내)을 그냥 지나가지 않고, 내야 바로 뒤에 멈춰 외야수를 기다리지 않음
 * 2) 투구: 릴리스 전 공은 투수가 쥐고 있음 (pitchHold 구간 = 시작 ~ 릴리스)
 * 3) 경기 결과는 3D 재생 스크립트 생성과 무관 (같은 시드 → 같은 점수)
 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { LiveBaseballGame } from '../liveGameEngine';
import { prepareLiveUserGame, simulateNextRegularGame } from '../simulator';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import { planPlayback } from '../../live3d/playbackPlanner';
import { fielderHome } from '../../live3d/fieldGeometry';
import type { Live3DSnapshot, PlaybackScript } from '../../live3d/types';

function prepare(seed: number, team: string) {
  let career = createNewCareer({ teamId: team as never, gmName: '3D수비테스터', seed });
  career.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 6; i++) {
    const p = prepareLiveUserGame(career);
    if (p) return { career, prepared: p };
    career = simulateNextRegularGame(career).nextCareer;
  }
  throw new Error('no user game');
}

const INF = ['1B', '2B', 'SS', '3B'];
let groundHits = 0;
let pitchScripts = 0;
let dives = 0;

for (const seed of [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]) {
  const { career, prepared } = prepare(seed, seed % 2 ? 'SSG' : 'LG');
  const ctx = { stadiumName: prepared.ctx.stadiumName, date: prepared.ctx.date };
  const ref = new LiveBaseballGame(prepared.input, career.playerTeamId, prepared.seed);
  ref.autoManageUser = true;
  let guard = 0;
  while (!ref.isFinal && guard++ < 20000) ref.advance();

  const g = new LiveBaseballGame(prepared.input, career.playerTeamId, prepared.seed);
  g.autoManageUser = true;
  let prev: Live3DSnapshot = buildLive3DSnapshot(g, ctx);
  guard = 0;
  while (!g.isFinal && guard++ < 20000) {
    g.advance();
    const next = buildLive3DSnapshot(g, ctx);
    const script: PlaybackScript | null = planPlayback({ prev, next });
    if (script?.pitch && script.pitchHold) {
      pitchScripts++;
      assert.equal(script.pitchHold.actorId, 'F:P');
      assert.ok(script.pitchHold.tRelease > 0.5 && script.pitchHold.tRelease < 2, `release ${script.pitchHold.tRelease}`);
    }
    if (script) {
      // 공 순간이동 금지 (같은 시각 두 키가 0.4m 넘게 떨어짐 = 타격·포구·송구 때 공이 튐)
      for (let i = 1; i < script.ball.length; i++) {
        const a = script.ball[i - 1];
        const k = script.ball[i];
        const d = Math.hypot(k.pos[0] - a.pos[0], k.pos[1] - a.pos[1], k.pos[2] - a.pos[2]);
        assert.ok(!(k.t - a.t <= 1e-4 && d > 0.4), `seed ${seed}: 공 순간이동 ${d.toFixed(2)}m (t ${k.t.toFixed(2)})`);
      }
      // 수비수는 사람 속도로만 이동 (베이스 커버·직선타 포구 등 11.5m/s 이하)
      for (const tr of script.actors) {
        if (!tr.actorId.startsWith('F:')) continue;
        const ks = tr.keys.filter((k) => k.pos);
        for (let i = 1; i < ks.length; i++) {
          const dt = ks[i].t - ks[i - 1].t;
          const d = Math.hypot(ks[i].pos![0] - ks[i - 1].pos![0], ks[i].pos![2] - ks[i - 1].pos![2]);
          assert.ok(dt <= 1e-3 || d / dt <= 11.5, `seed ${seed}: ${tr.actorId} ${(d / dt).toFixed(1)}m/s (${script.battedBall?.kind}/${script.battedBall?.outcome})`);
        }
      }
    }
    const bb = script?.battedBall;
    if (script && bb && bb.kind === 'ground' && (bb.outcome === 'hit1' || bb.outcome === 'hit2' || bb.outcome === 'hit3')) {
      groundHits++;
      const align = prev.alignment;
      const homes = INF.map((p) => fielderHome(p, align, prev.stadium.dims));
      const tC = script.contactT ?? 0;
      // 공이 내야(홈에서 40m 이내)를 지나는 동안 내야수 기본 위치에서 3m 이상 떨어져 지나감
      for (const k of script.ball) {
        if (k.t < tC || k.pos[1] > 1.5) continue;
        const d0 = Math.hypot(k.pos[0], k.pos[2]);
        if (d0 > 40) continue;
        for (const h of homes) {
          const d = Math.hypot(k.pos[0] - h[0], k.pos[2] - h[2]);
          assert.ok(d >= 3, `seed ${seed}: 땅볼 안타가 내야수 ${d.toFixed(1)}m 옆을 지나감`);
        }
      }
      // 공이 처음 멈추는 곳(외야수가 잡는 곳)은 내야수보다 충분히 깊은 곳
      const maxInfDepth = Math.max(...homes.map((h) => Math.hypot(h[0], h[2])));
      const after = script.ball.filter((k) => k.t >= tC);
      let stop = after[after.length - 1];
      for (let i = 1; i < after.length; i++) {
        const a = after[i - 1];
        const b = after[i];
        if (Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) < 1e-3 && b.t - a.t > 0.1) {
          stop = a;
          break;
        }
      }
      const stopD = Math.hypot(stop.pos[0], stop.pos[2]);
      assert.ok(stopD > maxInfDepth + 10, `seed ${seed}: 공이 ${stopD.toFixed(1)}m 에 멈춤 (내야수 최대 깊이 ${maxInfDepth.toFixed(1)}m)`);
      if (INF.some((p) => script.actors.find((a) => a.actorId === `F:${p}`)?.keys.some((k) => k.clip === 'catch_ground' && k.t > tC))) dives++;
    }
    prev = next;
  }
  // 결과 불변
  const a = buildLive3DSnapshot(g, ctx);
  const b = buildLive3DSnapshot(ref, ctx);
  assert.deepEqual([a.awayRuns, a.homeRuns, a.awayHits, a.homeHits], [b.awayRuns, b.homeRuns, b.awayHits, b.homeHits], `seed ${seed} 결과 불변`);
}

assert.ok(groundHits >= 5, `땅볼 안타 표본 ${groundHits}`);
assert.ok(pitchScripts > 500, `투구 장면 ${pitchScripts}`);
console.log(`  ✓ 땅볼 안타 ${groundHits}개: 내야수 3m 이내 통과 없음 · 외야까지 굴러감 · 다이빙 ${dives}회`);
console.log(`  ✓ 투구 장면 ${pitchScripts}개: 릴리스 전 공은 투수가 쥠`);
console.log('  ✓ 공 순간이동 없음 · 수비수 이동 속도 사람 수준');
console.log('live3dFielding: 3 passed');
