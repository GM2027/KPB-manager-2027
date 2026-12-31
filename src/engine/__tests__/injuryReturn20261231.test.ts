import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { INJURY_ACTIVATION_WAIT_DAYS } from '../injuryRecallEngine';
import { approveRehabFirstTeamActivation, hydrateInjuryRehabStateInPlace } from '../injuryRehabEngine';
import { simulateNextRegularGame } from '../simulator';
import { demotePlayer } from '../transactions';
import type { CareerSave, Player } from '../../types/kbo';

const ME = 'LG';
const base: CareerSave = createNewCareer({ teamId: ME, gmName: '테스터', seed: 4242, skipPreGameEditor: true });
base.phase = 'REGULAR_SEASON';
base.editorNoInjuries = true;
const started = simulateNextRegularGame(base).nextCareer;

const hurt = (c: CareerSave, p: Player, days: number) => {
  p.injury = {
    id: `inj-r${c.gamesPlayed}-${p.id}`, playerId: p.id, playerName: p.name, teamId: ME, description: '테스트 햄스트링 손상',
    severity: days >= 21 ? '장기' : '보통', daysTotal: days, daysRemaining: days, occurredRound: c.gamesPlayed, occurredDate: '2027-04-01',
  };
  p.gameDayActive = false;
  hydrateInjuryRehabStateInPlace(c, p);
};
const pickBest = (c: CareerSave, ids: string[]) =>
  ids.map((id) => c.players[id]).filter((p) => p.category === '국내' && !p.injury && !p.isTwoWay).sort((a, b) => b.ability - a.ability)[0];
const run = (c: CareerSave, id: string, max: number) => {
  let n = 0;
  while (n < max && c.players[id].rosterTier !== '1군') {
    c = simulateNextRegularGame(c).nextCareer;
    n++;
  }
  return { c, n };
};

// 1. 장기 부상 주전 타자: 승인하지 않아도 자동으로 1군·주전 자리에 복귀
{
  let c = structuredClone(started);
  const p = pickBest(c, c.teams[ME].lineupOrder);
  const pos = c.teams[ME].lineupPositions[p.id] ?? p.position;
  hurt(c, p, 21);
  assert.deepEqual(p.injury!.startingSlot, { kind: 'LINEUP', position: pos });
  c = demotePlayer(c, p.id);
  assert.ok(!c.teams[ME].lineupOrder.includes(p.id));
  // 완치 직후에는 승인 대기 상태
  c.players[p.id].injury!.daysRemaining = 1;
  c.players[p.id].lastDemotedRound = c.gamesPlayed - 20;
  c.players[p.id].injury!.occurredRound = c.gamesPlayed - 20;
  const waiting = simulateNextRegularGame(c).nextCareer;
  assert.equal(waiting.players[p.id].injury?.awaitingUserActivation, true);
  const r = run(waiting, p.id, 10);
  assert.equal(r.c.players[p.id].rosterTier, '1군', '승인 없이도 복귀');
  assert.ok(r.n >= 1 && r.n <= INJURY_ACTIVATION_WAIT_DAYS + 1, `${r.n}경기 뒤 복귀`);
  assert.equal(r.c.players[p.id].injury, null);
  assert.ok(r.c.teams[ME].lineupOrder.includes(p.id), '주전 타순 복귀');
  assert.equal(new Set(r.c.teams[ME].lineupOrder).size, 9);
  assert.ok(Object.values(r.c.players).filter((x) => x.teamId === ME && x.rosterTier === '1군').length <= 30);

  // 단장이 직접 승인하면 바로 주전으로
  const ok = approveRehabFirstTeamActivation(waiting, p.id).nextCareer;
  assert.equal(ok.players[p.id].rosterTier, '1군');
  assert.ok(ok.teams[ME].lineupOrder.includes(p.id));

  // 기존 세이브에서 이미 승인 대기로 묶여 있던 선수도 풀림
  const legacy = structuredClone(waiting);
  const lp = legacy.players[p.id];
  delete lp.injury!.activationWaitDays;
  delete lp.injury!.startingSlot;
  assert.equal(run(legacy, p.id, 10).c.players[p.id].rosterTier, '1군');
}

// 2. 말소 시점 기록 없이 내려간 부상 선수(로스터 자동 정비)도 복귀, 선발투수는 로테이션으로
{
  const c = structuredClone(started);
  const p = pickBest(c, c.teams[ME].rotationOrder);
  hurt(c, p, 6);
  p.rosterTier = '2군';
  p.lastDemotedRound = undefined;
  const t = c.teams[ME];
  t.rotationOrder = t.rotationOrder.filter((id) => id !== p.id);
  const r = run(c, p.id, 14);
  assert.equal(r.c.players[p.id].rosterTier, '1군');
  assert.ok(r.c.teams[ME].rotationOrder.includes(p.id), '선발 로테이션 복귀');
  assert.ok(!r.c.teams[ME].bullpenOrder.includes(p.id));
}

console.log('injuryReturn20261231: ALL PASSED');
