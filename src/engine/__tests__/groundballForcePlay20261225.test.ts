/**
 * 1루 주자 땅볼 송구 판단 회귀 테스트
 * - 타자가 1루에서 아웃됐는데 1루 주자가 1루에 남는 결과 금지
 * - 2루수·유격수는 병살이 아니면 대부분 2루 포스아웃을 선택
 * - 주자 수 보존 (주자 + 타자 = 남은 주자 + 득점 + 아웃), 3D 송구 방향과 결과 일치
 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { basePosition, dist2D } from '../../live3d/fieldGeometry';
import { planPlayback } from '../../live3d/playbackPlanner';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import type { Live3DSnapshot } from '../../live3d/types';
import { advanceOnForcedGroundOut, chooseForcedOutBase, type OutBase } from '../groundballPlay';
import { LiveBaseballGame, type LiveOffenseTactic } from '../liveGameEngine';
import { prepareLiveUserGame } from '../simulator';

// 1) 주자 이동 규칙: 모든 주자 배치 × 아웃 베이스
for (const r2 of [null, 'r2']) {
  for (const r3 of [null, 'r3']) {
    for (const outBase of [1, 2, 3, 4] as OutBase[]) {
      if (outBase === 3 && !r2) continue;
      if (outBase === 4 && !(r2 && r3)) continue;
      for (const goes of [false, true]) {
        const m = advanceOnForcedGroundOut<string>({ base1: 'r1', base2: r2, base3: r3 }, outBase, () => 'bat', goes);
        const left = [m.base1, m.base2, m.base3, m.scored].filter(Boolean);
        assert.equal(new Set(left).size, left.length, '같은 주자가 두 곳에 있으면 안 됨');
        assert.equal(left.length + 1, 2 + (r2 ? 1 : 0) + (r3 ? 1 : 0), '아웃 1개만 사라짐');
        assert.notEqual(m.base1, 'r1', '포스 상태의 1루 주자는 1루에 남을 수 없음');
        assert.equal(m.base1, outBase === 1 ? null : 'bat');
        if (r2 && r3 && outBase !== 4) assert.equal(m.scored, 'r3', '만루 포스: 3루 주자 득점');
      }
    }
  }
}

// 2) 야수별 선택
const rate = (pos: string, want: OutBase, extra = {}) => {
  let n = 0;
  for (let i = 0; i < 1000; i++) {
    const s = { hasRunner2: false, hasRunner3: false, outs: 0, fielderPos: pos, runner1Speed: 64, turnDP: 64, ...extra };
    if (chooseForcedOutBase(s, i / 1000) === want) n += 1;
  }
  return n / 1000;
};
assert.ok(rate('2B', 2) >= 0.8 && rate('SS', 2) >= 0.8, '2루수·유격수는 2루 포스아웃 우선');
assert.equal(rate('2B', 1, { runnerGoing: true }), 1, '히트앤드런은 1루 송구');
assert.ok(rate('SS', 4, { hasRunner2: true, hasRunner3: true, alignment: 'infield_in' }) >= 0.75, '만루 전진 수비는 홈 송구');

// 3) 실제 라이브 경기 (자동 운영 + 번트·스퀴즈·히트앤드런 작전)
type Peek = { base1: { batterId: string } | null; base2: { batterId: string } | null; base3: { batterId: string } | null; offenseTactic: LiveOffenseTactic };
const seen: Record<string, number> = {};
const hit = (k: string) => (seen[k] = (seen[k] ?? 0) + 1);
const career = createNewCareer({ teamId: '한화', gmName: '포스플레이', seed: 7, skipPreGameEditor: true });
career.phase = 'REGULAR_SEASON';
const prepared = prepareLiveUserGame(career)!;
const ctx = { stadiumName: prepared.ctx.stadiumName, date: prepared.ctx.date };
const plans: (LiveOffenseTactic | null)[] = [null, 'sac_bunt', 'bunt_hit', 'squeeze', 'hit_and_run'];

for (const plan of plans) {
  for (let seed = 1; seed <= (plan ? 14 : 30); seed++) {
    const g = new LiveBaseballGame(prepared.input, career.playerTeamId, seed);
    const peek = g as unknown as Peek;
    g.autoManageUser = plan === null;
    let prev: Live3DSnapshot = buildLive3DSnapshot(g, ctx);
    let guard = 0;
    while (!g.isFinal && guard++ < 20000) {
      if (plan && g.phase === 'PRE_PA') peek.offenseTactic = plan;
      g.advance();
      const next = buildLive3DSnapshot(g, ctx);
      const play = next.lastPlay;
      const fresh = play && play.seq !== prev.lastPlay?.seq;
      if (fresh && play.battedBall && prev.inning === next.inning && prev.half === next.half) {
        const bb = play.battedBall;
        const r1 = prev.bases[0]?.id;
        const live = next.phase !== 'HALF_END' && !next.isFinal;
        if (live) {
          const before = prev.bases.filter(Boolean).length + 1;
          const after = next.bases.filter(Boolean).length + play.scoredRunnerIds.length + (next.outs - prev.outs);
          assert.equal(after, before, `주자 수 보존 ${bb.kind}/${bb.outcome}/${bb.outBase ?? ''} ${plan}`);
        }
        const rolled = bb.kind === 'ground' || bb.kind === 'bunt';
        if (live && r1 && rolled && play.isOut) {
          assert.notEqual(next.bases[0]?.id, r1, `땅볼·번트 아웃인데 1루 주자가 1루에 남음 (${bb.outcome}, ${plan})`);
        }
        hit(`${bb.kind}/${bb.outcome}${bb.outBase ? bb.outBase : ''}`);
        if (bb.outcome === 'fc') {
          const script = planPlayback({ prev, next })!;
          const base = bb.outBase === 4 ? ([0, 0, 0.5] as [number, number, number]) : basePosition(bb.outBase!);
          const last = script.ball[script.ball.length - 1].pos;
          assert.ok(dist2D(last, base) < 3, `송구가 ${bb.outBase}루로 가야 함 (${dist2D(last, base).toFixed(1)}m)`);
          if (live) assert.equal(script.summary.batterEndBase, 1, '야수선택 타자는 1루에 산다');
        }
      }
      prev = next;
    }
    assert.ok(g.isFinal, '경기가 끝까지 진행');
    // 박스스코어 득점 = 최종 점수
    const r = g.getResult();
    const runs = (b: { R: number }[]) => b.reduce((s, x) => s + x.R, 0);
    assert.equal(runs(r.awayBatters), r.awayRuns);
    assert.equal(runs(r.homeBatters), r.homeRuns);
  }
}
console.log(seen);
assert.ok((seen['ground/fc2'] ?? 0) > 20, '2루 포스아웃이 나와야 함');
assert.ok((seen['bunt/fc2'] ?? 0) + (seen['bunt/fc3'] ?? 0) > 0, '번트 실패 포스아웃');
assert.ok((seen['popup/out'] ?? 0) > 0);
console.log('groundballForcePlay20261225.test passed');
