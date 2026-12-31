import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { getPlayerRetirementAlert } from '../leagueLifeEngine';
import { getLowPotentialRetireChance } from '../lowPotentialRetirement';
import { advanceToNextSeason } from '../transactions';
import type { CareerSave, Player } from '../../types/kbo';

const USER = '한화';
const c: CareerSave = createNewCareer({ teamId: USER, gmName: '테스터', seed: 77, skipPreGameEditor: true });
c.gamesPlayed = c.totalRegularGames;
c.phase = 'OFFSEASON';
c.pendingAwardsCeremonySeason = null;

const template = Object.values(c.players).find((p) => p.rosterTier === '2군' && p.category === '국내' && p.role === '타자' && !p.isTwoWay)!;
const add = (id: string, patch: Partial<Player>): Player => {
  const p: Player = {
    ...structuredClone(template), id, permanentId: id, name: id, rosterTier: '2군', militaryStatus: '군필',
    age: 25, birthDate: `${c.season - 25}-05-05`, ability: 50, potential: 55, serviceYears: 0,
    acquisitionInfo: undefined, rookieInfo: undefined, draftYear: c.season - 5, overseasTrainingLocation: undefined, ...patch,
  };
  c.players[id] = p;
  return p;
};
const N = 40;
for (const [k, teamId] of [['ai', 'KIA'], ['user', USER]] as const) {
  for (let i = 0; i < N; i++) add(`low-${k}-${i}`, { teamId });
}
for (let i = 0; i < N; i++) {
  add(`prospect-${i}`, { teamId: USER, potential: 72 });
  add(`rookie-${i}`, { teamId: USER, age: 20, birthDate: `${c.season - 20}-05-05`, draftYear: c.season - 1, acquisitionInfo: { type: '드래프트', label: '신인', draftYear: c.season - 1 } });
  add(`soldier-${i}`, { teamId: USER, militaryStatus: '복무 중', militaryReturnDate: `${c.season + 2}-06-01` } as Partial<Player>);
}

// 확률: 나이가 많을수록, 잠재력이 낮을수록 높고 대상이 아니면 0
{
  const at = (patch: Partial<Player>, age: number, playedFirstTeam = false) =>
    getLowPotentialRetireChance({ ...structuredClone(c.players['low-ai-0']), ...patch }, { age, finishedSeason: c.season, playedFirstTeam });
  assert.ok(at({}, 22) > 0 && at({}, 22) < at({}, 25) && at({}, 25) < at({}, 28));
  assert.ok(at({ potential: 45 }, 25) > at({}, 25));
  assert.equal(at({ potential: 60 }, 25), 0, '잠재력 60은 대상 아님');
  assert.equal(at({}, 35), 0, '35세부터는 베테랑 규칙');
  assert.equal(at({}, 25, true), 0, '1군 실전 선수 제외');
  assert.equal(at({ category: '외국인' }, 25), 0);
}

// 미리 알림
assert.equal(getPlayerRetirementAlert(c.players['low-user-0'], c.season)?.level, '은퇴 검토');
assert.equal(getPlayerRetirementAlert(c.players['prospect-0'], c.season), null);
assert.equal(getPlayerRetirementAlert(c.players['rookie-0'], c.season), null);

const next = advanceToNextSeason(c).nextCareer;
const retired = (prefix: string) => Object.values(next.players).filter((p) => p.id.startsWith(prefix) && p.rosterTier === '은퇴');
for (const k of ['low-ai-', 'low-user-']) {
  const n = retired(k).length;
  assert.ok(n >= N * 0.4 && n <= N * 0.95, `${k} 은퇴 ${n}/${N}`);
}
for (const k of ['prospect-', 'rookie-', 'soldier-']) assert.equal(retired(k).length, 0, `${k} 은퇴 없음`);
// 유명 선수 위주의 진로 목록·코치 시장을 채우지 않고, 구단 라인업에도 남지 않음
const goneIds = new Set(retired('low-').map((p) => p.id));
assert.ok(!(next.retiredCareerTracker ?? []).some((r) => goneIds.has(r.playerId)));
assert.ok(!(next.faCoaches ?? []).some((x) => x.name.startsWith('low-')));
for (const t of Object.values(next.teams)) {
  for (const id of [...t.lineupOrder, ...t.benchOrder, ...t.rotationOrder, ...t.bullpenOrder]) assert.ok(!goneIds.has(id));
}
assert.ok((next.newsFeed ?? []).some((x) => x.headline.startsWith('[조기 은퇴]')));

console.log('lowPotentialEarlyRetire20261231: ALL PASSED');
