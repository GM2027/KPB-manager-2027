/**
 * 3D 중계 재생 스크립트 검증
 * 1) 스냅샷·재생 스크립트 생성은 경기 엔진 결과에 영향을 주지 않는다 (같은 시드 → 같은 결과)
 * 2) 엔진이 확정한 결과와 3D 연출이 일치한다 (안타 공중 포구 금지, 홈런만 담장 너머, 아웃 타구는 수비 처리)
 * 3) 주자 최종 위치·득점이 다음 상태와 일치한다
 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { LiveBaseballGame } from '../liveGameEngine';
import { prepareLiveUserGame, simulateNextRegularGame } from '../simulator';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import { ballCrossesFence, maxBallDistance, planIdle, planPlayback } from '../../live3d/playbackPlanner';
import { basePosition, dist2D, fenceDistanceAt } from '../../live3d/fieldGeometry';
import type { Live3DSnapshot, PlaybackScript } from '../../live3d/types';

function lastPos(script: PlaybackScript, actorId: string): [number, number, number] | null {
  const tr = script.actors.find((a) => a.actorId === actorId);
  if (!tr) return null;
  let p: [number, number, number] | null = null;
  for (const k of tr.keys) if (k.pos) p = k.pos;
  return p;
}

function isVisibleAtEnd(script: PlaybackScript, actorId: string): boolean {
  const tr = script.actors.find((a) => a.actorId === actorId);
  if (!tr) return false;
  let v = true;
  for (const k of tr.keys) if (k.visible !== undefined) v = k.visible;
  return v;
}

function prepare(seed: number, team: string) {
  let career = createNewCareer({ teamId: team as never, gmName: '3D테스터', seed });
  career.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 6; i++) {
    const p = prepareLiveUserGame(career);
    if (p) return { career, prepared: p };
    career = simulateNextRegularGame(career).nextCareer;
  }
  throw new Error('no user game');
}

function runWithPlayback(seeds: number[]) {
  let scripts = 0;
  let inPlay = 0;
  let hits = 0;
  let hrs = 0;
  let airOuts = 0;
  const outcomes = new Map<string, number>();
  for (const seed of seeds) {
    const { career, prepared } = prepare(seed, seed % 2 ? 'LG' : 'KIA');
    const ctx = { stadiumName: prepared.ctx.stadiumName, date: prepared.ctx.date };

    // 같은 시드의 기준 경기 (3D 미사용)
    const ref = new LiveBaseballGame(prepared.input, career.playerTeamId, prepared.seed);
    ref.autoManageUser = true;
    let guard = 0;
    while (!ref.isFinal && guard++ < 20000) ref.advance();

    const g = new LiveBaseballGame(prepared.input, career.playerTeamId, prepared.seed);
    g.autoManageUser = true;
    let prev: Live3DSnapshot = buildLive3DSnapshot(g, ctx);
    planIdle(prev);
    guard = 0;
    while (!g.isFinal && guard++ < 20000) {
      g.advance();
      const next = buildLive3DSnapshot(g, ctx);
      const script = planPlayback({ prev, next });
      if (script) {
        scripts += 1;
        assert.ok(Number.isFinite(script.duration) && script.duration > 0 && script.duration < 40, `duration ${script.duration}`);
        for (const k of script.ball) assert.ok(k.pos.every(Number.isFinite), 'ball key finite');
        for (const a of script.actors) for (const k of a.keys) if (k.pos) assert.ok(k.pos.every(Number.isFinite), 'actor key finite');
        // 결과 공개 시점: 장면 안에서, 투구 도착보다 늦게 (점수·문자중계가 3D 보다 먼저 뜨지 않도록)
        const reveal = script.revealT;
        assert.ok(typeof reveal === 'number' && reveal > 0 && reveal < script.duration, `결과 공개 시각 ${reveal} / ${script.duration} [${script.summary.outcome}]`);
        if (typeof script.pitchT === 'number') assert.ok(reveal > script.pitchT, '결과는 투구 도착 뒤에 공개');
        const bb = script.battedBall;
        if (bb && typeof script.contactT === 'number') assert.ok(reveal >= script.contactT + 0.3, '타구 결과는 타격 뒤에 공개');
        if (bb) {
          inPlay += 1;
          outcomes.set(bb.outcome, (outcomes.get(bb.outcome) ?? 0) + 1);
          const fence = fenceDistanceAt(next.stadium.dims, Math.max(-44, Math.min(44, bb.sprayDeg)));
          if (bb.outcome === 'hr') {
            hrs += 1;
            assert.equal(script.summary.ballOverFence, true, '홈런은 담장을 넘어야 함');
            assert.ok(maxBallDistance(script) > fence, '홈런 비거리는 담장보다 길어야 함');
          } else {
            assert.equal(script.summary.ballOverFence, false);
            assert.equal(ballCrossesFence(script, next.stadium.dims), false, `비홈런 타구는 담장 안 (${bb.outcome} ${maxBallDistance(script).toFixed(1)} / ${fence.toFixed(1)})`);
          }
          if (bb.outcome === 'hit1' || bb.outcome === 'hit2' || bb.outcome === 'hit3') {
            hits += 1;
            assert.equal(script.summary.ballCaughtInAir, false, '안타 타구는 공중 포구로 그리면 안 됨');
          }
          if ((bb.outcome === 'out' || bb.outcome === 'sf') && bb.kind !== 'ground' && bb.kind !== 'bunt') {
            airOuts += 1;
            assert.equal(script.summary.ballCaughtInAir, true, '뜬공·직선타 아웃은 포구로 그려야 함');
          }
        }
        // 주자 최종 위치 = 다음 상태 (같은 하프이닝 진행 중일 때)
        if (next.phase !== 'HALF_END' && !next.isFinal && prev.inning === next.inning && prev.half === next.half) {
          next.bases.forEach((r, i) => {
            if (!r) return;
            const p = lastPos(script, `O:${r.id}`);
            if (!p) return; // 대주자 등 새로 등장한 주자
            const d = dist2D(p, basePosition(i + 1));
            assert.ok(d < 4.5, `주자 ${r.name} 최종 위치가 ${i + 1}루와 달라짐 (${d.toFixed(1)}m) [${script.summary.outcome}]`);
          });
          for (const id of next.lastPlay?.scoredRunnerIds ?? []) {
            if (script.actors.some((a) => a.actorId === `O:${id}`)) {
              assert.equal(isVisibleAtEnd(script, `O:${id}`), false, '득점 주자는 홈인 후 퇴장');
            }
          }
        }
      }
      prev = next;
    }
    // 3D 스냅샷·스크립트 생성이 결과에 영향 없음
    assert.equal(g.awayRuns, ref.awayRuns, '3D 재생 여부와 무관하게 같은 결과');
    assert.equal(g.homeRuns, ref.homeRuns);
    assert.deepEqual(g.getLinescore(), ref.getLinescore());
    assert.equal(JSON.stringify(g.getResult()), JSON.stringify(ref.getResult()), '박스스코어·기록 전체 동일');
  }
  console.log(`  ✓ scripts=${scripts} inPlay=${inPlay} hits=${hits} hr=${hrs} airOuts=${airOuts} outcomes=${JSON.stringify(Object.fromEntries(outcomes))}`);
  assert.ok(inPlay > 50 && hits > 10 && airOuts > 5);
}

runWithPlayback([101, 202, 303, 404]);
console.log('live3dPlayback.test passed');
