import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { optimizeBattingLineup } from '../lineupOptimizer';
import {
  getRookieSeniorityVoteFactor,
  getYoungRookieLineupBonus,
  isYoungAwardRookie,
  YOUNG_ROOKIE_MAX_BOOST,
} from '../rookieShowcase';
import { simulateNextRegularSeries } from '../simulator';
import { setCareerPhase } from '../transactions';
import type { CareerSave } from '../../types/kbo';

const USER = '한화';
const start: CareerSave = setCareerPhase(
  createNewCareer({ teamId: USER, gmName: '테스터', seed: 77, skipPreGameEditor: true }),
  'REGULAR_SEASON'
);
start.seasonArcInitializedSeason = undefined;
const before = new Map(Object.values(start.players).map((p) => [p.id, p.ability]));
const c = simulateNextRegularSeries(start).nextCareer;

// 시즌 초: AI 구단 1~2년차 유망주가 1군 전력으로 올라옴
const bloomed = Object.values(c.players).filter(
  (p) => isYoungAwardRookie(p, c.season) && p.ootpRatings && p.teamId !== USER && p.rosterTier === '1군' && p.ability - (before.get(p.id) ?? 0) >= 3 && p.ability >= 66
);
assert.ok(bloomed.length >= 1 && bloomed.length <= 4, `개화 ${bloomed.length}명`);
for (const p of bloomed) {
  assert.ok(p.ability - before.get(p.id)! <= YOUNG_ROOKIE_MAX_BOOST + 1, `${p.id} 상승폭`);
  assert.ok(p.ability <= p.potential);
}
// 사용자 구단 신인의 능력치는 자동으로 크게 바꾸지 않음
for (const p of Object.values(c.players)) {
  if (p.teamId === USER && isYoungAwardRookie(p, c.season)) assert.ok(p.ability - before.get(p.id)! <= 2);
}

// 라인업: 개화한 1~2년차 타자는 가산점을 받고, 깊은 부진이면 사라짐
const hitter = structuredClone(Object.values(c.players).find((p) => p.role === '타자' && !p.isTwoWay && p.teamId !== USER && p.category === '국내')!);
hitter.ability = 72;
hitter.rookieEligibility = { season: c.season, eligible: true, entryYear: c.season, entryYearNumber: 1, priorInnings: 0, priorOuts: 0, priorPA: 0, hasOverseasProCareer: false, alreadyWonRookieOfYear: false, reason: '' };
hitter.seasonArc = { season: c.season, kind: '깜짝활약', firstHalfDelta: 2, secondHalfDelta: 2 };
hitter.stats = { G: 0, PA: 0, AB: 0, H: 0, B2: 0, B3: 0, HR: 0, TB: 0, RBI: 0, R: 0, BB: 0, HBP: 0, SO: 0, SF: 0, SB: 0 };
assert.ok(getYoungRookieLineupBonus(hitter, c.season) > 0);
assert.equal(getYoungRookieLineupBonus({ ...hitter, rookieEligibility: { ...hitter.rookieEligibility, entryYearNumber: 4 } }, c.season), 0);
hitter.stats = { ...hitter.stats, G: 40, PA: 150, AB: 140, H: 24, TB: 30, BB: 8 };
assert.equal(getYoungRookieLineupBonus(hitter, c.season), 0);
for (const tid of ['KIA', 'LG'] as const) assert.equal(new Set(optimizeBattingLineup(c, tid).lineupOrder).size, 9);

// 투표: 연차가 낮을수록 유리하되 격차는 작음
const f = [1, 2, 3, 4, 5, 6].map(getRookieSeniorityVoteFactor);
for (let i = 1; i < f.length; i++) assert.ok(f[i] < f[i - 1]);
assert.ok(f[0] / f[5] < 1.3);

console.log('youngRookieAward20261231: ALL PASSED');
