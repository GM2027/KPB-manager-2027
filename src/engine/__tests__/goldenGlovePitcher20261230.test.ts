/** 골든글러브 투수 부문: 선발 우선, 마무리는 역대급 시즌일 때만 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { PitcherStats } from '../../types/kbo';
import { computeGoldenGlovePitcherScore, computeNormalizedPitcherScore, runOfficialSeasonAwardsCeremonyInPlace } from '../kboAwardsEngine';
import { computeLiveAwardRaces } from '../leagueLifeEngine';

const base = createNewCareer({ teamId: 'LG', gmName: '골글', seed: 1230, skipPreGameEditor: true });
base.phase = 'REGULAR_SEASON';
const staff = Object.values(base.players).filter((p) => p.role === '투수' && !p.isTwoWay && p.rosterTier === '1군');
const starter = staff.find((p) => p.position === 'SP')!;
const closer = staff.find((p) => p.position === 'CL')!;
const zero: PitcherStats = { ...(starter.stats as PitcherStats) };
for (const k of Object.keys(zero) as (keyof PitcherStats)[]) if (typeof zero[k] === 'number') (zero as unknown as Record<string, number>)[k] = 0;
const ip = (n: number) => n * 3;

type Line = Partial<PitcherStats>;
const run = (sp: Line, cl: Line, gamesPlayed = 144) => {
  const c = structuredClone(base);
  for (const p of Object.values(c.players)) if (p.role === '투수') p.stats = { ...zero };
  c.players[starter.id].stats = { ...zero, ...sp };
  c.players[closer.id].stats = { ...zero, ...cl };
  c.gamesPlayed = gamesPlayed;
  const live = computeLiveAwardRaces(c).goldenGloveByPos.find((g) => g.positionLabel === '투수')!.candidates[0].playerId;
  c.phase = 'OFFSEASON';
  const official = runOfficialSeasonAwardsCeremonyInPlace(c).awards.goldenGloves.find((g) => g.positionLabel === '투수')!.playerId;
  return { live, official, c };
};

const bigCloser: Line = { G: 60, outs: ip(61), ER: 12, H: 44, BB: 14, SO: 60, W: 7, L: 3, SV: 40 };
// 실제로 마무리가 받던 상황: 11승 · ERA 2.01 선발
const good = run({ G: 29, GS: 29, outs: ip(179), ER: 40, H: 150, BB: 40, SO: 151, W: 11, L: 8 }, bigCloser);
assert.ok(
  computeNormalizedPitcherScore(good.c.players[closer.id]) > computeNormalizedPitcherScore(good.c.players[starter.id]),
  '일반 평가 점수는 마무리가 더 높은 조건'
);
assert.equal(good.official, starter.id);
assert.equal(good.live, starter.id, '예상 순위도 시상식과 같은 기준');

// 선발이 평범하고 마무리가 역대급이면 마무리도 가능
const weak = run({ G: 28, GS: 28, outs: ip(150), ER: 65, H: 160, BB: 55, SO: 110, W: 10, L: 9 }, { ...bigCloser, ER: 6, SV: 46 });
assert.equal(weak.official, closer.id);
assert.equal(weak.live, closer.id);

// 시즌 중 예상도 선발 우선 (초반·중반)
for (const [games, f] of [[24, 1 / 6], [72, 1 / 2]] as const) {
  const part = (l: Line): Line => Object.fromEntries(Object.entries(l).map(([k, v]) => [k, Math.round((v as number) * f)]));
  assert.equal(
    run(part({ G: 30, GS: 30, outs: ip(180), ER: 42, H: 150, BB: 42, SO: 150, W: 12, L: 6 }), part(bigCloser), games).live,
    starter.id,
    `${games}경기`
  );
}

// 선발 점수는 그대로
assert.equal(computeGoldenGlovePitcherScore(good.c.players[starter.id]), computeNormalizedPitcherScore(good.c.players[starter.id]));
console.log('goldenGlovePitcher20261230: ALL PASSED');
