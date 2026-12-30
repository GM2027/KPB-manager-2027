/** 방송 카메라: 이벤트 → 연출 → 상태 관리 → 위치 · 교체 장면 · 리플레이 (1·2·4·8배속) */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { computeShot, Damped, guardPose, parkShot, PARK_CAMERAS } from '../../live3d/broadcast/cameraRig';
import { direct, directingTier, isTense, situationOf, type ShotRequest } from '../../live3d/broadcast/director';
import { replayPlan, segmentSpeed } from '../../live3d/broadcast/replay';
import { atBatScene, finalScene, halfStartScene, introScene, pitchingChangeScene } from '../../live3d/broadcast/scenes';
import { CameraStateMachine, CUT_COOLDOWN } from '../../live3d/broadcast/stateMachine';
import { boundaryRadius, type Vec3 } from '../../live3d/fieldGeometry';
import { planIdle, planPlayback } from '../../live3d/playbackPlanner';
import { sampleBall, samplePos } from '../../live3d/scene/playbackState';
import { buildLive3DSnapshot } from '../../live3d/snapshot';
import type { CameraShot, Live3DSnapshot, PlaybackScript } from '../../live3d/types';
import { LiveBaseballGame } from '../liveGameEngine';
import { prepareLiveUserGame } from '../simulator';

const ok = (s: string) => console.log('  ✓ ' + s);
const career = createNewCareer({ teamId: 'LG', gmName: 'x', seed: 5, skipPreGameEditor: true } as Parameters<typeof createNewCareer>[0]);
career.phase = 'REGULAR_SEASON';
const pr = prepareLiveUserGame(career)!;
const ctx = { stadiumName: pr.ctx.stadiumName, date: pr.ctx.date, round: pr.ctx.round };

// 실제 경기 4개의 장면
const plays: { s: PlaybackScript; prev: Live3DSnapshot; next: Live3DSnapshot }[] = [];
for (const seed of [21, 22, 23, 24]) {
  const g = new LiveBaseballGame(pr.input, career.playerTeamId, seed);
  const ref = new LiveBaseballGame(pr.input, career.playerTeamId, seed);
  g.autoManageUser = ref.autoManageUser = true;
  let prev = buildLive3DSnapshot(g, ctx);
  for (let i = 0; i < 1500 && !g.isFinal; i++) {
    g.advance();
    ref.advance();
    const next = buildLive3DSnapshot(g, ctx);
    const s = planPlayback({ prev, next, special: true });
    if (s) plays.push({ s, prev, next });
    prev = next;
  }
  assert.deepEqual([g.homeRuns, g.awayRuns, g.log.length], [ref.homeRuns, ref.awayRuns, ref.log.length], '경기 결과 불변');
}
const outcomes = new Set(plays.map((p) => p.s.summary.outcome));
for (const o of ['hr', 'strikeout', 'walk', 'hit1', 'hit2', 'dp', 'out']) assert.ok(outcomes.has(o), o + ' 장면 있음');

// 1) 투구는 항상 중계 카메라 · 컷 간격 · 배속별 전환 수
const near = (a: number, b: number) => a > b - 1e-6;
for (const rate of [1, 2, 4, 8]) {
  const m = new CameraStateMachine();
  const opt = { rate, autoCut: true, special: true };
  let now = 0;
  let cuts = 0;
  let forced = 0;
  let last = -9;
  const shots = new Map<CameraShot, number>();
  for (const { s, prev } of plays) {
    m.load(direct(s, situationOf(prev), opt));
    const f = s.pitchFlight;
    for (let t = 0; t < s.duration; t += rate / 60) {
      now += 1 / 60;
      if (m.update(t, now)) {
        if (m.current.force || m.current.shot === 'broadcast') forced++;
        else assert.ok(!m.current.cut || near(now - last, CUT_COOLDOWN), `컷 간격 ${(now - last).toFixed(2)}s (${m.current.shot} · ${rate}x)`);
        last = now;
        cuts++;
        shots.set(m.current.shot, (shots.get(m.current.shot) ?? 0) + 1);
      }
      if (f && t > rate / 60 && t >= f.tRelease - 0.9 && t <= f.tPlate) assert.equal(m.current.shot, 'broadcast', `${s.key} 투구 중 ${m.current.shot} (${rate}x)`);
    }
    // 장면 사이 대기
    now += 0.26;
  }
  const per = cuts / plays.length;
  assert.ok(per < 3.2, `장면당 전환 ${per.toFixed(2)}`);
  if (rate <= 2) for (const x of ['batter', 'catcher_close', 'pitcher', 'infield', 'outfield', 'homerun', 'landing', 'runner', 'relay', 'dugout', 'plate', 'foul', 'base'] as CameraShot[]) assert.ok((shots.get(x) ?? 0) > 0, `${x} 카메라 사용 (${rate}x)`);
  if (rate === 1) assert.ok(shots.has('crowd'), '관중석 카메라');
  if (rate === 8) for (const x of shots.keys()) assert.ok(['broadcast', 'infield', 'outfield', 'homerun'].includes(x), `8배속 ${x}`);
  if (rate === 4) for (const x of ['dugout', 'crowd', 'catcher_close'] as CameraShot[]) assert.ok(!shots.has(x), `4배속 ${x} 생략`);
  ok(`${rate}배속: 장면 ${plays.length}개 · 장면당 전환 ${per.toFixed(2)}회 · 강제/복귀 ${forced}`);
}
assert.equal(directingTier({ rate: 1, autoCut: false, special: true }), 0);

// 2) 같은 장면 = 같은 연출 (무작위 아님) · 원본 장면을 바꾸지 않음
{
  const p = plays.find((x) => x.s.summary.outcome === 'hr')!;
  const before = JSON.stringify(p.s);
  const o = { rate: 1, autoCut: true, special: true };
  const a = direct(p.s, situationOf(p.prev), o);
  assert.deepEqual(a, direct(p.s, situationOf(p.prev), o));
  const plan = replayPlan(p.s, situationOf(p.prev))!;
  assert.equal(plan.reason, 'homerun');
  assert.equal(JSON.stringify(p.s), before);
  const order = a.filter((r) => r.state === 'SPECIAL' || r.force).map((r) => r.shot);
  assert.deepEqual(order.filter((x, i) => ['homerun', 'landing', 'fireworks', 'runner', 'dugout', 'plate'].includes(x) && order.indexOf(x) === i), ['homerun', 'landing', 'fireworks', 'runner', 'dugout', 'plate'], '비행 → 담장 → 축포 → 주루 → 덕아웃 → 홈');
  ok('결정적 연출 · 홈런 순서');
}

// 3) 상태 머신: 낮은 우선순위는 최소 유지 뒤 · 높은 우선순위는 먼저 · 중복 무시 · 복귀
{
  const r = (t: number, shot: CameraShot, priority: number, x: Partial<ShotRequest> = {}): ShotRequest => ({ t, shot, priority, state: 'CUTAWAY', min: 1, cut: true, ...x });
  const m = new CameraStateMachine();
  m.load([r(0, 'pitcher', 20, { min: 2 }), r(0.7, 'batter', 10), r(0.8, 'pitcher', 20, { min: 2 }), r(1.2, 'plate', 80, { until: 3 })]);
  m.update(0, 10);
  assert.equal(m.current.shot, 'pitcher');
  const n = m.serial;
  m.update(0.7, 10.7);
  assert.equal(m.current.shot, 'pitcher', '최소 유지 시간');
  m.update(0.8, 10.8);
  assert.equal(m.serial, n, '같은 카메라 중복 전환 없음');
  m.update(1.2, 11.2);
  assert.equal(m.current.shot, 'plate', '우선순위');
  m.update(3, 13);
  assert.equal(m.current.shot, 'broadcast', '복귀');
  ok('상태 머신 규칙');
}

// 4) 카메라 위치: 유한값 · 지면 위 · 경기장 안 · 타구가 화면 안
{
  const dims = plays[0].prev.stadium.dims;
  const all: CameraShot[] = ['broadcast', 'catcher', 'batter', 'pitcher', 'catcher_close', 'mound', 'duel', 'dolly', 'infield', 'relay', 'outfield', 'landing', 'homerun', 'fireworks', 'foul', 'fielder', 'runner', 'base', 'plate', 'first', 'third', 'dugout', 'crowd', 'celebration', 'path', 'aerial', 'ceremony', 'ceremony_side', 'ceremony_crane', 'trophy'];
  for (const park of [null, ...Object.keys(PARK_CAMERAS)])
    for (const shot of all)
      for (const aspect of [0.6, 1.6])
        for (const actor of [null, [19.4, 0, -19.4], [-30, 0, -80], [0, 0, 0]] as (Vec3 | null)[]) {
          const p = guardPose(parkShot(shot, { ball: actor ? [actor[0], 8, actor[2]] : null, actor, batterX: 0.95, aspect, base: 2, since: 1, dims, park }), dims, []);
          assert.ok([...p.pos, ...p.target, p.fov].every(Number.isFinite), shot);
          assert.ok(p.pos[1] >= 0.6 && p.fov > 1 && p.fov < 75, `${shot} ${p.pos[1]} ${p.fov}`);
          if (p.pos[1] < 9) assert.ok(Math.hypot(p.pos[0], p.pos[2]) <= boundaryRadius(dims, (Math.atan2(p.pos[0], -p.pos[2]) * 180) / Math.PI), shot + ' 경기장 안');
        }
  const g = guardPose({ pos: [1, 1.5, 1], target: [0, 1, 0], fov: 20 }, dims, [[1, 0, 1.2]]).pos;
  assert.ok(Math.hypot(g[0] - 1, g[2] - 1.2) > 1.29, '선수 몸을 뚫지 않음');
  let checked = 0;
  for (const { s } of plays) {
    const c = s.events.find((e) => e.type === 'contact');
    if (!c) continue;
    const shot: CameraShot = c.detail === 'hr' ? 'homerun' : c.detail === 'fly' || c.detail === 'line' || c.detail === 'hit' ? 'outfield' : 'infield';
    const land = s.events.find((e) => e.type === 'over_fence' || e.type === 'catch' || e.type === 'gather')?.t ?? c.t + 1;
    for (let t = c.t + 0.15; t < land; t += 0.1) {
      const ball = sampleBall(s.ball, t);
      if (!ball) continue;
      const p = computeShot(shot, { ball, actor: null, batterX: -0.95, aspect: 1.6, ballSpeed: 25 });
      const a = p.target.map((x, i) => x - p.pos[i]);
      const b = ball.map((x, i) => x - p.pos[i]);
      const cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
      assert.ok((Math.acos(Math.min(1, cos)) * 180) / Math.PI < p.fov / 2, `${shot} 공이 화면 밖 (${s.key} t=${t.toFixed(1)})`);
      checked++;
    }
  }
  const d = new Damped(0);
  let max = 0;
  for (let i = 0; i < 200; i++) max = Math.max(max, d.to(10, 0.3, 1 / 60));
  assert.ok(Math.abs(d.value - 10) < 1e-3 && max <= 10.001, '지나치지 않는 감쇠');
  ok(`카메라 ${all.length}종 · 타구 추적 ${checked}지점`);
}

// 5) 리플레이: 실제 장면 구간만 · 0.25/0.5배속 · 너무 길지 않음
{
  const seen = new Map<string, number>();
  for (const { s, prev } of plays) {
    const p = replayPlan(s, situationOf(prev));
    if (!p) continue;
    seen.set(p.reason, (seen.get(p.reason) ?? 0) + 1);
    let sec = 0;
    for (const g of p.segments) {
      assert.ok(g.t0 >= 0 && g.t1 <= s.duration && g.t1 > g.t0);
      assert.ok(g.speed === 0.25 || g.speed === 0.5);
      for (let t = g.t0; t < g.t1; t += segmentSpeed(g, t) / 60) sec += 1 / 60;
    }
    assert.ok(sec < 9, `${p.reason} ${sec.toFixed(1)}초`);
  }
  assert.ok(seen.has('homerun') && seen.size >= 3, [...seen.keys()].join());
  const n = [...seen.values()].reduce((a, b) => a + b, 0) / 4;
  assert.ok(n < 22, `경기당 리플레이 ${n}`);
  ok(`리플레이 경기당 ${n.toFixed(1)}회 (${[...seen].map((x) => x.join(' ')).join(' · ')})`);
}

// 6) 교체·이닝·타석·종료 장면
{
  const sn = plays[40].next;
  const list = [introScene(sn), halfStartScene(sn, true), halfStartScene(sn, false), pitchingChangeScene(sn), atBatScene(sn, false, isTense(situationOf(sn))), atBatScene(sn, true, false), finalScene({ ...sn, isFinal: true, homeRuns: 3, awayRuns: 2, half: 'bottom' }), finalScene({ ...sn, isFinal: true, homeRuns: 3, awayRuns: 2, half: 'top' })];
  for (const s of list) {
    assert.ok(s && s.duration > 1.5 && s.duration < 9, s?.key);
    assert.equal(s!.revealT, null);
    const fast = s!.actors.filter((a) => {
      const k = a.keys.filter((x) => x.pos);
      return k.some((x, i) => i > 0 && x.t > k[i - 1].t && Math.hypot(x.pos![0] - k[i - 1].pos![0], x.pos![2] - k[i - 1].pos![2]) / (x.t - k[i - 1].t) > 9.5);
    });
    assert.equal(fast.length, 0, `${s!.key} 너무 빠른 이동 ${fast.map((a) => a.actorId)}`);
    const reqs = direct(s!, situationOf(sn), { rate: 1, autoCut: true, special: true });
    assert.ok(reqs.length > 0, s!.key);
  }
  const p = list[3]!.actors.find((a) => a.actorId === 'F:P')!;
  assert.ok(Math.hypot(samplePos(p.keys, 0)![0]) > 10 && Math.abs(samplePos(p.keys, 3)![0]) < 0.1, '새 투수가 마운드로');
  assert.equal(planIdle({ ...sn, isFinal: true }).events.length, 0, '경기 뒤 카메라 유지');
  ok('교체·이닝·타석·종료 장면');
}

// 7) 타석 단위 진행 중 투수가 바뀌면 새 투수가 던짐
{
  const p = plays.find((x) => x.s.pitch && x.prev.phase === 'IN_PA')!;
  const prev = { ...p.prev, phase: 'PRE_PA' as const, fielders: { ...p.prev.fielders, P: { ...p.prev.fielders.P, id: 'old' } } };
  const s = planPlayback({ prev, next: p.next })!;
  assert.equal(s.cast.find((c) => c.actorId === 'F:P')!.person!.id, p.next.fielders.P.id);
  ok('교체된 투수가 던짐');
}

// 8) 도루: 슬라이딩은 베이스 앞에서 시작해 한 번만 재생되고, 벤트레그·헤드퍼스트가 모두 쓰임
{
  const styles = new Set<string>();
  const base = plays.find((x) => x.prev.fielders.P && x.prev.batter)!.prev;
  for (let i = 0; i < 24; i++) {
    const runner = { ...base.batter!, id: `steal-${i}` };
    const prev = { ...base, isFinal: false, bases: [runner, null, null] as typeof base.bases };
    const next = { ...prev, version: prev.version + 1 + i, bases: [null, runner, null] as typeof base.bases };
    const s = planPlayback({ prev, next })!;
    assert.equal(s.summary.outcome, 'steal');
    const keys = s.actors.find((a) => a.actorId === `O:steal-${i}`)!.keys;
    const slides = keys.filter((k) => k.clip === 'slide' || k.clip === 'slide_head');
    assert.equal(slides.length, 1, '슬라이딩은 한 번');
    styles.add(slides[0].clip!);
    const end = keys.filter((k) => k.pos).at(-1)!;
    assert.ok(end.t > slides[0].t + 0.25, '도착 전에 미끄러지기 시작');
    const bag = [0, 0, -38.8];
    const d = Math.hypot(end.pos![0] - bag[0], end.pos![2] - bag[2]);
    assert.ok(d > 0.6 && d < 1.5, `베이스 앞에서 멈춤 ${d}`);
    assert.ok(s.events.some((e) => e.type === 'steal' && e.base === 2));
  }
  assert.deepEqual([...styles], ['slide_head'], '슬라이딩은 사용자 제공 헤드퍼스트 동작');
  ok('도루 헤드퍼스트 슬라이딩');
}

// 9) 안타: 외야 송구는 공·받는 베이스가 함께 보이는 넓은 화면, 달리는 주자는 송구가 끝난 뒤 마지막에만
{
  let throws = 0;
  let finals = 0;
  for (const { s, prev } of plays) {
    const th = s.events.filter((e) => e.type === 'throw' && e.detail === 'outfield');
    const reqs = direct(s, situationOf(prev), { rate: 1, autoCut: true, special: true });
    if (/^hit[123]$/.test(s.summary.outcome)) {
      const end = th.at(-1)?.until ?? 0;
      const run = reqs.filter((r) => r.shot === 'runner' || r.shot === 'plate');
      assert.ok(run.length <= 1, `주자 화면은 한 번 (${s.key})`);
      for (const r of run) assert.ok(r.t >= end, `송구 중 주자 화면 (${s.key})`);
      const hero = s.events.find((e) => e.type === 'final_run');
      if (hero) {
        finals++;
        const k = s.actors.find((a) => a.actorId === hero.actorId)!.keys.filter((x) => x.pos);
        assert.ok(k.some((x, i) => i > 0 && x.t > end + 0.4 && Math.hypot(x.pos![0] - k[i - 1].pos![0], x.pos![2] - k[i - 1].pos![2]) > 2), '송구 뒤에도 달리고 있음');
      }
    }
    for (const e of th) {
      throws++;
      const last = e.base === 4 ? e.until! - 0.7 : e.until!;
      for (let t = e.t; t < last; t += 0.1) {
        const ball = sampleBall(s.ball, t)!;
        for (const aspect of [0.8, 1.78]) {
          const p = computeShot('relay', { ball, actor: null, batterX: 1, aspect, pos: e.pos });
          const f = p.target.map((x, i) => x - p.pos[i]);
          const yaw = (v: number[]) => Math.atan2(v[0], -v[2]);
          const pitch = (v: number[]) => Math.atan2(v[1], Math.hypot(v[0], v[2]));
          // 좁은 세로 화면은 공만은 항상 화면 안에
          for (const q of aspect < 1 ? [ball] : [ball, e.pos!]) {
            const v = q.map((x, i) => x - p.pos[i]);
            const half = ((p.fov / 2) * Math.PI) / 180;
            assert.ok(Math.abs(pitch(v) - pitch(f)) < half && Math.abs(yaw(v) - yaw(f)) < Math.atan(Math.tan(half) * aspect) + 0.03, `송구 화면 밖 (${s.key} t=${t.toFixed(1)} ${aspect})`);
          }
          assert.ok(p.fov >= 22, '너무 가까운 송구 화면');
        }
      }
    }
  }
  assert.ok(throws > 40 && finals > 15, `${throws} ${finals}`);
  ok(`외야 송구 ${throws}회 넓은 화면 · 마지막 주자 ${finals}회`);
}
console.log('broadcastCamera20261229: PASSED');
