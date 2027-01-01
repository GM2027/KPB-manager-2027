/** 다른 구단이 새로 영입한 외국인·아시아쿼터의 직전 소속팀 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { reconcileAiForeignSlotsInPlace } from '../foreignLifecycleEngine';
import { ensureLeagueLifeStateInPlace } from '../leagueLifeEngine';
import { SeededRng } from '../rng';

const c = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 5, skipPreGameEditor: true });
for (const p of Object.values(c.players)) {
  if (p.teamId !== 'LG' && p.category !== '국내') p.rosterTier = '제외후보';
}
const before = new Set(Object.keys(c.players));
reconcileAiForeignSlotsInPlace(c, new SeededRng(3), 2028, '2027-12-01');
const fresh = Object.values(c.players).filter((p) => !before.has(p.id));
assert.ok(fresh.length >= 30);
const clubless = /40인|퍼시픽리그 1군|중화프로야구 1군|호주프로야구 1군/;
const prefix: Record<string, RegExp> = { 일본: /^JPB /, 대만: /^CPBL /, 호주: /^ABL /, 도미니카: /^LIDOM /, 멕시코: /^LMB /, 푸에르토리코: /^LIDOM /, 파나마: /^LIDOM / };
const recOf = (career: typeof c, id: string) => career.leagueAcquisitions!.find((r) => r.playerId === id)!;
for (const p of fresh) {
  assert.ok(p.previousLeagueClub && !clubless.test(p.previousLeagueClub), p.previousLeagueClub);
  assert.match(p.previousLeagueClub!, prefix[p.nationality!] ?? /^(AAA|APB) /);
  assert.equal(recOf(c, p.id).previousTeamLabel, p.previousLeagueClub);
}
assert.ok(new Set(fresh.map((p) => p.previousLeagueClub)).size >= 8, '여러 구단이 나옴');

// 이전 버전 세이브: 불러오면 구단명으로 바뀌고 다시 불러와도 그대로
const old = structuredClone(c);
const t = old.players[fresh[0].id];
t.previousLeagueClub = 'APB 40인 · AAA 트리플A';
recOf(old, t.id).previousTeamLabel = 'APB 40인 · AAA 트리플A';
t.careerTeamHistory = [
  { teamLabel: '40인', league: 'MLB', mlbTeamName: '40인', fromSeason: 2026, toSeason: 2027 },
  { teamLabel: '테스트 구단', teamId: t.teamId, league: 'KBO', fromSeason: 2028 },
];
// 실제 선수의 직전 소속은 바꾸지 않음
const real = Object.values(old.players).find((p) => p.category === '외국인' && p.originType !== 'virtual' && !p.id.startsWith('ai-for-rep-'));
if (real) real.previousLeagueClub = 'AAA 마이너리그 (미국)';
ensureLeagueLifeStateInPlace(old);
assert.equal(t.previousLeagueClub, fresh[0].previousLeagueClub);
assert.equal(recOf(old, t.id).previousTeamLabel, t.previousLeagueClub);
assert.ok(!t.careerTeamHistory!.some((h) => h.teamLabel === '40인') && t.careerTeamHistory!.length >= 1);
if (real) assert.equal(real.previousLeagueClub, 'AAA 마이너리그 (미국)');
ensureLeagueLifeStateInPlace(old);
assert.equal(t.previousLeagueClub, fresh[0].previousLeagueClub);

console.log('aiForeignPreviousClub20261228.test: ALL PASSED', real ? '' : '(실제 외국인 없음)');
