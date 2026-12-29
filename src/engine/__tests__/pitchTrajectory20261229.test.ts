/**
 * 3D 중계 투구 궤적 (2026.12.29-5) — 물리·좌우 반전·도착점·중계 연동
 */
import assert from 'node:assert/strict';
import { PITCH_SPECS, PLATE_Z, pitchZoneLabel, releasePoint, solvePitch, type PitcherTraits } from '../../live3d/pitchPhysics';
import { pitchPlateTarget, planPlayback } from '../../live3d/playbackPlanner';
import { buildLive3DSnapshot, pitcherFatigue } from '../../live3d/snapshot';
import { playSpeed, sampleBall, type PlaybackState } from '../../live3d/scene/playbackState';
import { createNewCareer } from '../../data/newGameTemplate';
import { prepareLiveUserGame } from '../simulator';
import { LiveBaseballGame, type LivePitch } from '../liveGameEngine';

const R: PitcherTraits = { throws: 'R', armSlot: '쓰리쿼터', control: 65, movement: 65 };
const L: PitcherTraits = { ...R, throws: 'L' };
const SPEED: Record<string, number> = { 포심: 148, 투심: 145, 싱커: 144, 커터: 140, 슬라이더: 134, 스위퍼: 130, 슬러브: 125, 커브: 120, 너클커브: 124, 체인지업: 131, 서클체인지업: 129, 포크볼: 132, 스플리터: 135, 너클볼: 112 };
const target: [number, number, number] = [0, 0.8, PLATE_Z];
const fly = (type: string, t: PitcherTraits = R, id = 7) => solvePitch({ pitchType: type, velocityKmh: SPEED[type], from: releasePoint(t), target, traits: t, id });

// 1) 구종 14종: 도착점 정확 · 위로 떠오르지 않음 · 꺾임 없이 매끄러움
assert.equal(Object.keys(PITCH_SPECS).length, 14);
for (const type of Object.keys(PITCH_SPECS)) {
  for (const t of [R, L]) {
    const f = fly(type, t);
    const end = f.path[f.path.length - 1].pos;
    assert.ok(Math.hypot(end[0] - target[0], end[1] - target[1], end[2] - target[2]) < 1e-6, type + ' 도착점');
    assert.ok(f.duration > 0.35 && f.duration < 0.75, type + ' 비행 시간 ' + f.duration);
    let prevSlope = Infinity;
    let turn = 0;
    for (let i = 1; i < f.path.length - 1; i++) {
      const [a, b, c] = [f.path[i - 1], f.path[i], f.path[i + 1]];
      const slope = (b.pos[1] - a.pos[1]) / (b.pos[2] - a.pos[2]);
      // 세로 기울기는 계속 아래로만 (스스로 떠오르는 공 없음)
      if (type !== '너클볼') assert.ok(slope <= prevSlope + 1e-6, type + ' 떠오름');
      prevSlope = slope;
      const u = [b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]];
      const v = [c.pos[0] - b.pos[0], c.pos[1] - b.pos[1], c.pos[2] - b.pos[2]];
      const cos = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v));
      turn = Math.max(turn, Math.acos(Math.min(1, cos)));
    }
    assert.ok(turn < 0.012, type + ' 급격한 꺾임 ' + turn);
  }
}

// 2) 구종별 움직임 (cm · 던지는 팔 쪽 +, 위 +)
const m = Object.fromEntries(Object.keys(PITCH_SPECS).map((k) => { const f = fly(k); return [k, { h: f.horizontal * 100, v: f.induced * 100, rpm: f.spin.rpm }]; }));
assert.ok(m.포심.v > 35 && m.포심.v < 55, '포심 수직 ' + m.포심.v);
assert.ok(m.투심.h > m.포심.h + 10 && m.싱커.v < m.투심.v, '투심·싱커');
assert.ok(m.커터.h < 0 && m.커터.v < m.포심.v, '커터');
assert.ok(m.스위퍼.h < m.슬라이더.h - 10, '스위퍼가 슬라이더보다 크게 옆으로');
assert.ok(m.커브.v < -25 && m.슬러브.v < 0 && m.슬러브.h < -10, '커브·슬러브');
assert.ok(m.서클체인지업.h > m.체인지업.h && m.체인지업.v < m.포심.v - 10, '체인지업');
assert.ok(m.포크볼.v < m.체인지업.v && m.스플리터.v < m.체인지업.v, '포크볼·스플리터');
assert.ok(m.너클볼.rpm < 150 && m.포크볼.rpm < 1300, '회전수');

// 3) 좌우 반전
for (const type of Object.keys(PITCH_SPECS)) {
  if (type === '너클볼') continue;
  const a = fly(type, R);
  const b = fly(type, L);
  a.path.forEach((k, i) => assert.ok(Math.abs(k.pos[0] + b.path[i].pos[0]) < 1e-6 && Math.abs(k.pos[1] - b.path[i].pos[1]) < 1e-6, type + ' 좌우 반전'));
}

// 4) 선수 능력·피로·팔 각도 차이
const good = fly('슬라이더', { ...R, grades: { 슬라이더: 95 }, movement: 85 });
const poor = fly('슬라이더', { ...R, grades: { 슬라이더: 50 }, movement: 45 });
assert.ok(good.spin.rpm > poor.spin.rpm + 200 && Math.abs(good.horizontal) > Math.abs(poor.horizontal), '구종 능력');
assert.ok(fly('포심', { ...R, fatigue: 1 }).induced < fly('포심', R).induced, '피로');
assert.ok(fly('포심', { ...R, armSlot: '사이드암' }).horizontal > fly('포심', R).horizontal + 0.1, '팔 각도');
const spread = (control: number) => { const v = Array.from({ length: 40 }, (_, i) => fly('포심', { ...R, control }, i + 1).horizontal); return Math.max(...v) - Math.min(...v); };
assert.ok(spread(40) > spread(90) * 1.5, '제구가 나쁘면 공마다 움직임이 들쭉날쭉');
assert.equal(pitcherFatigue(60, true), 0);
assert.ok(pitcherFatigue(110, true) > 0.3 && pitcherFatigue(40, false) > 0.2);

// 5) 몸쪽·바깥쪽: 3D 위치와 이름이 문자중계와 같은 쪽 (우타자는 3루 쪽 = -X)
const px = (x: number) => pitchPlateTarget({ x, y: 0 } as LivePitch)[0];
assert.ok(px(-0.8) < 0 && px(0.8) > 0);
assert.equal(pitchZoneLabel(-0.8, -0.8, 'R'), '몸쪽 낮게');
assert.equal(pitchZoneLabel(-0.8, 0.8, 'L'), '바깥쪽 높게');
assert.equal(pitchZoneLabel(0, 0, 'R'), '한가운데');

// 6) 실제 경기 한 판을 재생: 릴리스 → 홈플레이트 → 미트가 이어지고 결과는 그대로
const career = createNewCareer({ teamId: 'LG', gmName: 't', seed: 11, skipPreGameEditor: true });
career.phase = 'REGULAR_SEASON';
const pr = prepareLiveUserGame(career)!;
const g = new LiveBaseballGame(pr.input, career.playerTeamId, 5);
g.autoManageUser = true;
const ctx = { stadiumName: pr.ctx.stadiumName, date: pr.ctx.date };
let prev = buildLive3DSnapshot(g, ctx);
let pitches = 0;
let mitts = 0;
let contacts = 0;
for (let i = 0; i < 260 && !g.isFinal; i++) {
  g.advance();
  const next = buildLive3DSnapshot(g, ctx);
  const s = planPlayback({ prev, next });
  prev = next;
  const f = s?.pitchFlight;
  if (!s || !f || !s.pitch) continue;
  pitches++;
  assert.ok(f.rpm > 0 && f.zone, '회전수·위치 표시 값');
  assert.ok(Math.abs(s.pitchT! - f.tPlate) < 1e-6, '도착 시각');
  const at = sampleBall(s.ball, f.tPlate)!;
  assert.ok(Math.hypot(at[0] - f.target[0], at[1] - f.target[1], at[2] - f.target[2]) < 0.02, '홈플레이트 통과 위치');
  const rel = sampleBall(s.ball, f.tRelease)!;
  assert.ok(Math.hypot(rel[0] - f.release[0], rel[1] - f.release[1], rel[2] - f.release[2]) < 0.02, '릴리스 위치');
  if (f.mitt) {
    mitts++;
    const c = sampleBall(s.ball, f.tMitt! + 0.1)!;
    assert.ok(Math.hypot(c[0] - f.mitt[0], c[1] - f.mitt[1], c[2] - f.mitt[2]) < 0.02, '미트 위치');
  }
  if (f.contact) {
    contacts++;
    assert.equal(f.mitt, null, '맞은 공은 미트로 가지 않음');
  }
}
assert.ok(pitches > 100 && mitts > 40 && contacts > 10, [pitches, mitts, contacts].join('/'));

// 7) 리플레이: 투구가 날아가는 동안만 슬로모션
const st = { replay: true, t: 1.7, script: { pitchFlight: { tRelease: 1.55, tPlate: 2, tMitt: 2.03 } } } as unknown as PlaybackState;
assert.equal(playSpeed(st), 0.2);
assert.equal(playSpeed({ ...st, t: 0.5 }), 0.6);
assert.equal(playSpeed({ ...st, replay: false }), 1);
console.log('ALL PASSED', { pitches, mitts, contacts });
