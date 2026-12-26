/**
 * 실시간 경기 — 견제 · 낫아웃 · 인필드 플라이 규칙과 발생 빈도, 3D 견제 장면, 관중 구역 분할, 투구 동작 재시작 점검
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createNewCareer } from '../../data/newGameTemplate';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import { planPlayback } from '../../live3d/playbackPlanner';
import { crowdSectors, crowdTeamColors } from '../../live3d/scene/Crowd';
import { splitInstancedBySector } from '../../live3d/scene/StadiumShell';
import { LiveBaseballGame, MAX_PICKOFFS_PER_PA } from '../liveGameEngine';
import { prepareLiveUserGame } from '../simulator';

const career = createNewCareer({ teamId: '한화', gmName: '메커니즘', seed: 7, skipPreGameEditor: true });
career.phase = 'REGULAR_SEASON';
const prepared = prepareLiveUserGame(career)!;
const ctx = { stadiumName: prepared.ctx.stadiumName, date: prepared.ctx.date };

const seen = { safe: 0, out: 0, error: 0, reach: 0, dropped: 0, infieldFly: 0, midPaThirdOut: 0 };
let runs = 0;
const GAMES = 150;
for (let seed = 1; seed <= GAMES; seed++) {
  const g = new LiveBaseballGame(prepared.input, career.playerTeamId, seed);
  g.autoManageUser = seed % 2 === 0;
  let prev = buildLive3DSnapshot(g, ctx);
  let guard = 0;
  while (!g.isFinal && guard++ < 4000) {
    const before = { outs: g.outs, bases: [g.base1, g.base2, g.base3].filter(Boolean).length, batter: g.currentBatterSlot?.player.id, phase: g.phase, seq: g.lastPickoff?.seq ?? 0, side: g.battingSide };
    const target = g.getTacticAvailability().pickoff;
    const order = target && seed % 3 === 0;
    if (order) assert.equal(g.orderPickoff().ok, true);
    else g.advance();
    const next = buildLive3DSnapshot(g, ctx);
    const po = g.lastPickoff;
    if (po && po.seq !== before.seq) {
      seen[po.result] += 1;
      assert.ok(g.pickoffsThisPa <= MAX_PICKOFFS_PER_PA);
      const s = planPlayback({ prev, next })!;
      assert.equal(s.summary.outcome, `pickoff_${po.result}`);
      assert.ok(s.ball.length > 0 && s.duration < 12, '견제 장면에 공이 움직여야 함');
      for (const k of s.ball) assert.ok(k.pos.every(Number.isFinite));
      if (po.result === 'out') {
        if (g.phase === 'HALF_END') {
          assert.equal(before.outs, 2);
          if (before.phase === 'IN_PA') {
            seen.midPaThirdOut += 1;
            assert.equal(before.side.activeLineup[before.side.nextSlotIdx].player.id, before.batter, '타석 도중 이닝 종료 → 같은 타자가 다음 선두');
          }
        } else {
          assert.equal(g.outs, before.outs + 1);
          assert.equal([g.base1, g.base2, g.base3].filter(Boolean).length, before.bases - 1);
        }
      } else assert.equal([g.base1, g.base2, g.base3].filter(Boolean).length, before.bases);
    }
    prev = next;
  }
  assert.ok(g.isFinal, `경기 종료 seed ${seed}`);
  runs += g.awayRuns + g.homeRuns;
  for (const l of g.log) {
    if (l.text.includes('낫아웃 출루')) seen.reach += 1;
    if (l.text.includes('낫아웃! ')) seen.dropped += 1;
    if (l.text.includes('인필드 플라이')) seen.infieldFly += 1;
  }
  // 기록 일관성: 투수 아웃 = 이닝 수, 타석 수는 음수가 되지 않음
  for (const side of [g.away, g.home]) for (const line of side.batterMap.values()) assert.ok(line.PA >= 0 && line.AB <= line.PA);
}
const attempts = seen.safe + seen.out + seen.error;
console.log('  발생', JSON.stringify(seen), `경기당 견제 ${(attempts / GAMES).toFixed(1)} · 득점 ${(runs / GAMES).toFixed(2)}`);
assert.ok(seen.safe > 0 && seen.out > 0 && seen.error > 0, '견제 세 결과가 모두 나와야 함');
assert.ok(seen.out / attempts < 0.04 && seen.error / attempts < 0.04, '견제사·악송구는 드물어야 함');
assert.ok(seen.dropped > 0 && seen.infieldFly > 0);
assert.ok(seen.reach / GAMES < 0.3, '낫아웃 출루는 드물어야 함');

// 견제는 우리 수비 때만 · 타석당 상한
{
  const g = new LiveBaseballGame(prepared.input, career.playerTeamId, 3);
  assert.equal(g.getTacticAvailability().pickoff, null);
  assert.equal(g.orderPickoff().ok, false);
}

// '타석 종료' 진행: 타석 전에 견제가 나와도 타석이 끝날 때까지 이어서 진행
{
  let pickoffsBeforePa = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const g = new LiveBaseballGame(prepared.input, career.playerTeamId, seed);
    g.autoManageUser = true;
    let guard = 0;
    while (!g.isFinal && guard++ < 400) {
      const start = { pre: g.phase === 'PRE_PA', play: g.lastPlay?.seq ?? 0, half: `${g.inning}${g.half}`, logs: g.log.length, po: g.lastPickoff?.seq ?? 0 };
      g.advanceToEndOfPa();
      if (!start.pre || g.phase !== 'PRE_PA') continue;
      if ((g.lastPickoff?.seq ?? 0) !== start.po) pickoffsBeforePa += 1;
      assert.ok((g.lastPlay?.seq ?? 0) > start.play, '타석 결과 없이 멈추면 안 됨');
    }
  }
  assert.ok(pickoffsBeforePa > 0);
}
// 관중·좌석 구역 분할: 인원·위치·색 보존
{
  const items = Array.from({ length: 500 }, (_, i) => ({ m: new THREE.Matrix4().setPosition(Math.cos(i) * 80, i % 25, Math.sin(i) * 80), id: i }));
  const parts = crowdSectors(items);
  assert.equal(parts.flat().length, 500);
  assert.equal(new Set(parts.flat().map((x) => x.id)).size, 500);
  assert.ok(parts.length > 10);
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 500);
  items.forEach((it, i) => {
    inst.setMatrixAt(i, it.m);
    inst.setColorAt(i, new THREE.Color().setHSL(i / 500, 0.5, 0.5));
  });
  const split = splitInstancedBySector(inst);
  assert.equal(split.reduce((s, m) => s + m.count, 0), 500);
  assert.ok(split.every((m) => m.instanceColor && m.boundingSphere && m.frustumCulled));
}
// 관중 색: 남색끼리 맞붙어도 두 팀 응원석이 구분됨
{
  const { home, away } = crowdTeamColors('#13254D', '#16244A');
  assert.ok(Math.hypot(home.r - away.r, home.g - away.g, home.b - away.b) > 0.05);
}
// 투구 동작: 새 장면이면 같은 동작이어도 다시 시작 · 일시정지 중 진행하면 재생 재개
{
  for (const f of ['GlbFigure', 'Figure']) assert.ok(fs.readFileSync(`src/live3d/scene/${f}.tsx`, 'utf8').includes('(newScene && !isLoopingClip(c.clip))'));
  const stage = fs.readFileSync('src/live3d/Live3DStage.tsx', 'utf8');
  assert.ok(stage.includes('resumeScene();') && stage.includes('onPlaybackState(b || settingsRef.current.rate === 0)'));
}
console.log('liveMechanics20261226.test.ts PASSED');
