/** 3D 관중: 사람 모델 · 동작 · 자리 배치 · 점유율 · 경기 반응 */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNewCareer } from '../../data/newGameTemplate';
import { expectedOccupancy } from '../../live3d/attendance';
import { planPlayback } from '../../live3d/playbackPlanner';
import { react, placeCrowd } from '../../live3d/scene/Crowd';
import { BODIES, buildBody } from '../../live3d/scene/crowdBody';
import { bakeVat, CLIPS, clipIndex, SEAT_DROP, VAT_FRAMES } from '../../live3d/scene/crowdPoses';
import { crowdMoments, REACT } from '../../live3d/scene/crowdReact';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import type { TeamId } from '../../types/kbo';
import { LiveBaseballGame } from '../liveGameEngine';
import { prepareLiveUserGame } from '../simulator';

const ok = (s: string) => console.log('  ✓ ' + s);

// 1) 모델: 여섯 체형 · 키 · 거리별 무게
{
  assert.equal(BODIES.length, 6);
  for (const s of BODIES) {
    const near = buildBody(s, 'near');
    const mid = buildBody(s, 'mid');
    assert.ok(near.index.length / 3 < 1400 && mid.index.length / 3 < 400, s.name);
    for (const b of [near, mid]) {
      assert.ok(b.index.every((i) => i < b.count));
      const v = bakeVat(b);
      assert.equal(v.length, b.count * CLIPS.length * VAT_FRAMES * 4);
      assert.ok(v.every(Number.isFinite), s.name);
      // 앉으면 발이 발판 근처 · 서면 머리가 키만큼 올라감
      const range = (clip: number) => {
        let lo = 9;
        let hi = -9;
        for (let i = 0; i < b.count; i++) {
          if (b.part[i] === 5 || b.part[i] === 8) continue;
          const y = v[(clip * VAT_FRAMES * b.count + i) * 4 + 1];
          lo = Math.min(lo, y);
          hi = Math.max(hi, y);
        }
        return [lo, hi];
      };
      const sit = range(clipIndex('sit'));
      const stand = range(clipIndex('stand'));
      assert.ok(Math.abs(stand[0] + SEAT_DROP) < 0.05, `${s.name} 선 발 ${stand[0]}`);
      assert.ok(Math.abs(stand[1] + SEAT_DROP - 1.76 * s.h) < 0.16, `${s.name} 키 ${stand[1] + SEAT_DROP}`);
      assert.ok(stand[1] > sit[1] + 0.12, `${s.name} 서면 더 높음`);
    }
  }
  ok('여섯 체형 · 정밀/저폴리 · 앉기와 서기 높이');
}

// 2) 자리: 점유율이 맞고, 겹치지 않고, 응원석이 나뉨
{
  const seats: number[] = [];
  for (let r = 0; r < 20; r++) for (let a = 0; a < 360; a += 1) seats.push(Math.sin((a * Math.PI) / 180) * (32 + r * 0.85), 1 + r * 0.4, -20 - Math.cos((a * Math.PI) / 180) * (32 + r * 0.85));
  const arr = new Float32Array([...seats, ...seats.slice(0, 300)]); // 같은 자리 좌석 일부 중복
  const n = seats.length / 3;
  for (const occ of [0.4, 0.7, 1]) {
    const p = placeCrowd(arr, occ, 1e6, '#c30452', '#131230');
    assert.ok(Math.abs(p.length / n - occ) < 0.03, `점유율 ${occ} → ${(p.length / n).toFixed(3)}`);
  }
  const p = placeCrowd(arr, 0.9, 1e6, '#c30452', '#131230');
  const at = p.map((x) => new THREE.Vector3().setFromMatrixPosition(x.m));
  for (let i = 0; i < at.length; i += 7) for (let j = 0; j < at.length; j++) if (i !== j && Math.abs(at[i].y - at[j].y) < 0.3) assert.ok(Math.hypot(at[i].x - at[j].x, at[i].z - at[j].z) >= 0.43);
  const share = (side: number, fan: number) => {
    const s = p.filter((_, i) => Math.sign(at[i].x) === side && at[i].z > -20);
    return s.filter((x) => x.fan === fan).length / s.length;
  };
  assert.ok(share(1, 1) > 0.75 && share(-1, -1) > 0.65, '1루 홈 · 3루 원정');
  assert.equal(new Set(p.map((x) => x.body)).size, 6);
  assert.ok(p.some((x) => x.front) && p.filter((x) => x.front).length < p.length * 0.2, '맨 앞줄 구분');
  assert.ok(placeCrowd(arr, 1, 500, '#c30452', '#131230').length <= 500);
  ok('점유율 · 간격 · 응원석 · 체형 섞임');
}

const career = createNewCareer({ teamId: 'LG', gmName: 'x', seed: 5, skipPreGameEditor: true } as Parameters<typeof createNewCareer>[0]);
career.phase = 'REGULAR_SEASON';

// 3) 관중석 점유율: 인기·주말·포스트시즌 반영, 저장 자료는 그대로
{
  const before = JSON.stringify(career);
  const o = (homeTeam: string, awayTeam: string, date: string, isPostseason = false) => expectedOccupancy(career, { homeTeam: homeTeam as TeamId, awayTeam: awayTeam as TeamId, date, round: 60, isPostseason });
  assert.ok(o('NC', '키움', '2027-06-12') > o('NC', '키움', '2027-06-08'), '주말 > 평일');
  assert.ok(o('키움', 'LG', '2027-06-08', true) > o('키움', 'LG', '2027-06-08'), '포스트시즌 증가');
  assert.ok(o('LG', '두산', '2027-06-08') >= o('키움', 'NC', '2027-06-08'));
  assert.equal(JSON.stringify(career), before);
  ok('점유율 연동 · 저장 자료 변경 없음');
}

// 4) 실제 경기: 결과마다 두 응원석이 다르게 반응하고, 엔진 결과는 그대로
{
  const pr = prepareLiveUserGame(career)!;
  const seen = new Map<string, number>();
  for (const seed of [21, 22, 23]) {
    const g = new LiveBaseballGame(pr.input, career.playerTeamId, seed);
    const ref = new LiveBaseballGame(pr.input, career.playerTeamId, seed);
    g.autoManageUser = ref.autoManageUser = true;
    const ctx = { stadiumName: pr.ctx.stadiumName, date: pr.ctx.date, round: pr.ctx.round };
    let prev = buildLive3DSnapshot(g, ctx);
    for (let i = 0; i < 1500 && !g.isFinal; i++) {
      g.advance();
      ref.advance();
      const next = buildLive3DSnapshot(g, ctx);
      const s = planPlayback({ prev, next });
      prev = next;
      if (!s) continue;
      const m = crowdMoments(s);
      const o = s.summary.outcome;
      seen.set(o, (seen.get(o) ?? 0) + 1);
      assert.ok(m.every((x) => x.t >= 0 && x.sec > 0 && x.power > 0 && x.power <= 1));
      if (o === 'hr') assert.ok(m.some((x) => x.side === 'offense' && x.kind === REACT.big) && m.some((x) => x.side === 'defense' && x.kind === REACT.bad));
      if (o === 'strikeout') assert.ok(m.some((x) => x.side === 'defense' && x.kind === REACT.good) && m.some((x) => x.side === 'offense' && x.kind === REACT.bad));
      if (o === 'hit1') assert.ok(m.some((x) => x.side === 'offense' && x.kind === REACT.good) && !m.some((x) => x.side === 'defense' && x.kind === REACT.good));
      if (next.lastPlay && prev.lastPlay && s.sounds.some((x) => x.cue === 'cheer') && /^hit/.test(o)) assert.ok(m.some((x) => x.side === 'offense'));
    }
    assert.equal(g.homeRuns, ref.homeRuns);
    assert.equal(g.awayRuns, ref.awayRuns);
  }
  assert.ok((seen.get('hr') ?? 0) > 0 && (seen.get('strikeout') ?? 0) > 0 && (seen.get('hit1') ?? 0) > 0);
  ok(`경기 반응 (장면 ${[...seen.values()].reduce((a, b) => a + b, 0)}개)`);
}

// 5) 반응 이어 붙이기: 약한 반응이 환호를 덮지 않고, 새 반응이 오면 이전 반응은 이어서 사그라짐
{
  const u = [0, 1, 2, 3].map(() => new THREE.Vector4());
  react(u, true, REACT.big, 10, 8, 1);
  react(u, true, REACT.clap, 12, 2, 1);
  assert.equal(u[1].x, REACT.big);
  assert.equal(u[3].x, 0);
  react(u, true, REACT.good, 30, 3, 1);
  assert.equal(u[0].x, REACT.big);
  assert.equal(u[1].x, REACT.good);
  ok('반응 우선순위');
}
console.log('crowdSystem20261229: PASSED');
