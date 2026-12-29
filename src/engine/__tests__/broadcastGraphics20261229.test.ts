/** 3D 중계 고도화 (-14): 이닝 그래픽·나무 배트·공 궤적·송구·심판·볼넷·사구·동작 이음새 */
import assert from 'node:assert';
import fs from 'node:fs';
import { planPlayback, planIdle } from '../../live3d/playbackPlanner';
import type { ActorKey, PlaybackScript } from '../../live3d/types';
import { easeMove, samplePos } from '../../live3d/scene/playbackState';
import { smoothFrames } from '../../live3d/scene/rig';
import { BAT_FINISHES, batFinishOf } from '../../live3d/scene/batWood';
import { smoothAt } from '../../live3d/scene/ballRibbon';
import { slateHoldMs, upcomingBatters } from '../../live3d/InningSlate';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import { direct, situationOf } from '../../live3d/broadcast/director';
import { createNewCareer } from '../../data/newGameTemplate';
import { prepareLiveUserGame } from '../simulator';
import { LiveBaseballGame } from '../liveGameEngine';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('  ✓ ' + name);
};
const scripts: PlaybackScript[] = [];
const idle: PlaybackScript[] = [];
let snap0!: ReturnType<typeof buildLive3DSnapshot>;
const career = createNewCareer({ teamId: 'LG', gmName: 't', seed: 11, skipPreGameEditor: true });
career.phase = 'REGULAR_SEASON';
for (let seed = 1; seed <= 14; seed++) {
  const pr = prepareLiveUserGame(career)!;
  const g = new LiveBaseballGame(pr.input, career.playerTeamId, seed);
  g.autoManageUser = true;
  const ctx = { stadiumName: pr.ctx.stadiumName, date: pr.ctx.date };
  let prev = buildLive3DSnapshot(g, ctx);
  snap0 ??= prev;
  idle.push(planIdle(prev));
  for (let i = 0; i < 1500 && !g.isFinal; i++) {
    g.advance();
    const next = buildLive3DSnapshot(g, ctx);
    const s = planPlayback({ prev, next });
    if (s) scripts.push(s);
    prev = next;
  }
}
const keysOf = (s: PlaybackScript, id: string): ActorKey[] => s.actors.find((a) => a.actorId === id)?.keys ?? [];
const signal = (s: PlaybackScript, clip: string) => s.actors.filter((a) => a.actorId.startsWith('U:')).flatMap((a) => a.keys.filter((k) => k.clip === clip).map((k) => ({ id: a.actorId, t: k.t })));

t('여러 경기의 재생 장면을 만들었음', () => {
  assert.ok(scripts.length > 800, String(scripts.length));
  for (const o of ['walk', 'strikeout', 'hr', 'out']) assert.ok(scripts.some((s) => s.summary.outcome === o), o);
});

t('송구: 준비 동작이 릴리스 시각에 맞춰 시작하고, 공은 잡은 순간부터 릴리스까지 손에 있음', () => {
  let c = 0;
  for (const s of scripts)
    for (const h of s.throwHolds ?? []) {
      c++;
      assert.ok(h.tGot <= h.tMove && h.tMove < h.tRelease, s.key);
      const k = keysOf(s, h.actorId).find((x) => x.clip === 'throw' && Math.abs(x.t - h.tMove) < 1e-6);
      assert.ok(k && k.lead !== undefined && Math.abs(k.t + k.lead - h.tRelease) < 1e-6 && k.lead >= 0.2 && k.lead <= 0.43, s.key);
    }
  assert.ok(c > 200, String(c));
});

t('송구 받기: 공이 도착하면 받은 선수의 글러브 안에 있고, 다시 던질 때까지 유지', () => {
  let c = 0;
  for (const s of scripts)
    for (const r of s.receives ?? []) {
      c++;
      assert.ok(r.until >= r.t, s.key);
      const again = (s.throwHolds ?? []).find((h) => h.actorId === r.actorId && h.tRelease > r.t);
      if (again) assert.ok(r.until <= Math.max(r.t, again.tGot) + 1e-6, s.key);
      else assert.ok(r.until >= s.duration, s.key);
    }
  assert.ok(c > 200, String(c));
});

t('심판: 판정마다 맞는 동작', () => {
  for (const s of scripts) {
    const r = s.pitch?.result;
    if (s.summary.outcome === 'hr') assert.equal(signal(s, 'umpire_homer').length, 3, s.key);
    if (r === 'foul' && s.summary.outcome.startsWith('pitch')) assert.equal(signal(s, 'umpire_foul').length, 1, s.key);
    if (r === 'called_strike' && s.summary.outcome.startsWith('pitch')) assert.equal(signal(s, 'umpire_call').length, 1, s.key);
    if (s.summary.outcome === 'strikeout' && (r === 'called_strike' || r === 'swinging_strike')) assert.equal(signal(s, 'umpire_punch').length, 1, s.key);
    if (s.summary.outcome === 'walk' && s.pitch) assert.ok(signal(s, 'umpire_walk').length === 1, s.key);
    if (s.summary.outcome === 'out') assert.ok(signal(s, 'umpire_out').length >= 1, s.key);
    if (r === 'ball' && s.summary.outcome.startsWith('pitch')) assert.equal(signal(s, 'umpire_call').length + signal(s, 'umpire_punch').length, 0, s.key);
    for (const a of s.actors) if (a.actorId.startsWith('U:')) for (const k of a.keys) if (/umpire_(call|punch|out|safe|foul|homer|walk)/.test(k.clip ?? '')) assert.ok(k.t < s.duration, s.key);
  }
  assert.ok(scripts.some((s) => signal(s, 'umpire_safe').length > 0));
});

t('홈런: 담장 통과 → 축포 화면 → 베이스 일주', () => {
  const hrs = scripts.filter((s) => s.summary.outcome === 'hr');
  for (const s of hrs) {
    const over = s.events.find((e) => e.type === 'over_fence')!;
    const trot = s.events.find((e) => e.type === 'trot')!;
    const boom = s.sounds.filter((x) => x.cue === 'fireworks');
    assert.ok(boom.length === 2 && Math.abs(boom[0].t - over.t) < 1e-6 && boom[1].t < trot.t - 2, s.key);
    assert.ok(trot.t - over.t > 5 && trot.t - over.t < 7, s.key);
    // 축포가 끝나기 전에는 아무도 베이스를 돌지 않음
    for (const a of s.actors) if (a.actorId.startsWith('O:')) assert.ok(!a.keys.some((k) => k.clip === 'run' && k.t < trot.t - 1e-6), s.key);
    const score = s.events.filter((e) => e.type === 'score');
    assert.ok(score.length >= 1 && score.every((e) => e.t > trot.t && e.t < s.duration), s.key);
    for (const rate of [1, 2, 4]) {
      const q = direct(s, situationOf(snap0), { rate, autoCut: true, special: true });
      const f = q.find((r) => r.shot === 'fireworks')!;
      assert.ok(f && f.t > over.t && f.t < trot.t && q.some((r) => r.shot === 'runner' && r.t >= trot.t), s.key + ' ' + rate);
    }
  }
});

t('볼넷·사구: 걸어 나가기 시작한 타자가 다시 타격 자세를 잡지 않음', () => {
  for (const s of scripts.filter((x) => x.summary.outcome === 'walk' || x.summary.outcome === 'strikeout')) {
    const id = s.events.find((e) => e.type === 'walk' || e.type === 'strikeout')?.actorId;
    if (!id) continue;
    const ks = keysOf(s, id);
    const go = ks.find((k) => k.clip === 'jog' || k.clip === 'walk');
    if (go) assert.ok(!ks.some((k) => k.t > go.t && k.clip === 'bat_stance'), s.key);
  }
  const hbp = scripts.filter((s) => s.pitch?.result === 'hbp');
  assert.ok(hbp.length > 0, '사구 표본');
  for (const s of hbp) {
    assert.ok(s.actors.some((a) => a.keys.some((k) => k.clip === 'hit_by_pitch')), s.key);
    // 공이 옆으로 순간 이동하지 않고 곧장 몸으로
    for (let i = 1; i < s.ball.length; i++) {
      const [a, b] = [s.ball[i - 1], s.ball[i]];
      if (b.t <= (s.pitchT ?? 0) - 1) continue;
      const v = Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]) / Math.max(1e-3, b.t - a.t);
      assert.ok(v < 60, s.key + ' ' + v);
    }
  }
});

t('이동: 출발·도착 시각과 자리는 그대로, 속도만 부드럽게', () => {
  const keys: ActorKey[] = [{ t: 0, pos: [0, 0, 0] }, { t: 1, pos: [0, 0, 0] }, { t: 4, pos: [21, 0, 0] }, { t: 6, pos: [21, 0, 0] }];
  assert.equal(samplePos(keys, 1)![0], 0);
  assert.ok(Math.abs(samplePos(keys, 4)![0] - 21) < 1e-6);
  let last = -1;
  let lastV = 0;
  for (let x = 1; x <= 4.0001; x += 0.05) {
    const p = samplePos(keys, x)![0];
    assert.ok(p >= last - 1e-9);
    const v = (p - Math.max(0, last)) / 0.05;
    if (x > 1.01) assert.ok(Math.abs(v - lastV) < 1.6, 'speed step ' + x);
    last = p;
    lastV = v;
  }
  assert.equal(easeMove(keys, 5), 5);
});

t('동작 자세 보간: 원래 자세를 지나고, 중간에서 멈추거나 넘치지 않음', () => {
  const f = smoothFrames({ frames: [[0, { spine: [0, 0, 0] }], [0.5, { spine: [0.5, 0, 0] }], [1, { spine: [1, 0, 0] }]], loop: false });
  const at = (x: number) => f.find(([q]) => Math.abs(q - x) < 1e-6)![1].spine![0];
  assert.ok(Math.abs(at(0.5) - 0.5) < 1e-9);
  const i = f.findIndex(([q]) => Math.abs(q - 0.5) < 1e-6);
  assert.ok(f[i + 1][1].spine![0] - f[i][1].spine![0] > 0.02, '중간 자세에서 멈추지 않음');
  for (const [, p] of f) assert.ok(p.spine![0] >= -1e-9 && p.spine![0] <= 1 + 1e-9);
});

t('나무 배트: 선수마다 고정, 여러 종류', () => {
  assert.ok(BAT_FINISHES.length >= 6);
  const ids = Array.from({ length: 200 }, (_, i) => 'p' + i);
  assert.ok(new Set(ids.map((x) => batFinishOf(x))).size >= 6);
  for (const x of ids) assert.equal(batFinishOf(x), batFinishOf(x));
});

t('공 궤적: 점을 지나고, 빛 번짐 없는 흰 띠', () => {
  const pts = [0, 1, 2, 3].map((x): [number, number, number] => [x, x * x, 0]);
  pts.forEach((p, i) => assert.ok(Math.hypot(smoothAt(pts, i / 3)[0] - p[0], smoothAt(pts, i / 3)[1] - p[1]) < 1e-9));
  const src = fs.readFileSync('src/live3d/scene/ballRibbon.ts', 'utf8');
  assert.ok(!/glow/.test(src));
});

t('이닝 그래픽: 빠른 배속일수록 짧게', () => {
  assert.ok(slateHoldMs(1) > slateHoldMs(4) && slateHoldMs(4) >= slateHoldMs(8) && slateHoldMs(8) > 600);
  const L = Array.from({ length: 9 }, (_, i) => ({ id: 'b' + i })) as never[];
  assert.deepEqual(upcomingBatters(L, 'b7').map((x) => x.id), ['b7', 'b8', 'b0']);
  assert.equal(upcomingBatters(L, '없음').length, 0);
});

t('대기 장면: 심판은 편하게 서 있음', () => {
  for (const s of idle) assert.ok(keysOf(s, 'U:1B').every((k) => k.clip === 'idle'));
});
console.log('broadcastGraphics20261229: ' + n + ' passed');
