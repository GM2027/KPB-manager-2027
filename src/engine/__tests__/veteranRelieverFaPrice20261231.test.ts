/** 노장·불펜 FA 연평균 과열 방지: 기간만 줄고 총액은 그대로인 AI 제안이 나오지 않아야 함 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { Player } from '../../types/kbo';
import { advanceFaCompetitionRound, evaluateFaGradeAndComp, syncFaCompetitionMarketInPlace } from '../faCompetitionEngine';

const career = createNewCareer({ teamId: 'LG', gmName: '노장시세', seed: 202731, skipPreGameEditor: true });
career.phase = 'OFFSEASON';
career.currentDate = `${career.season}-11-26`;

const isReliever = (p: Player) => p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발';
const pool = Object.values(career.players).filter(
  (p) => p.category === '국내' && p.rosterTier === '1군' && p.teamId !== 'LG' && !p.releasedAfter2026
);
const bats = pool.filter((p) => p.role === '타자' && ['LF', 'RF', '1B'].includes(p.position)).slice(0, 3);
const arms = pool.filter(isReliever).slice(0, 4);

const setups: [Player, number, number][] = [
  [bats[0], 38, 79],
  [bats[1], 36, 80],
  [bats[2], 35, 82],
  [arms[0], 37, 79],
  [arms[1], 35, 82],
  [arms[2], 31, 84],
  [arms[3], 26, 85],
];
for (const [p, age, ability] of setups) {
  Object.assign(p, { age, ability, potential: Math.max(ability, age <= 26 ? 88 : ability) });
  p.serviceYears = 9;
  p.formerTeamId = p.teamId;
  p.rosterTier = 'FA';
  // 직전 고액 연봉이 불펜 몸값을 끌어올리지 않는지도 함께 확인
  p.contract = { ...p.contract, status: 'FA', currency: 'KRW', annualSalary: 20, yearsRemaining: 0, isFAEligible: true, pendingExtension: undefined };
}

syncFaCompetitionMarketInPlace(career, career.currentDate);
const checkBids = (c: typeof career) => {
  for (const [p, age] of setups) {
    const neg = c.faCompetition!.negotiations[p.id];
    if (!neg) continue;
    const v = evaluateFaGradeAndComp(c, p);
    const base = v.baseTotalBillion / v.fairYears;
    for (const b of neg.bids) {
      assert.ok(b.annualBillion <= base * 1.25 + 0.1, `${age}세 ${p.position} 입찰 연 ${b.annualBillion} (기준 연 ${base.toFixed(1)})`);
      if (isReliever(p)) assert.ok(b.annualBillion < (age >= 30 ? 18 : 28), `${age}세 불펜 연 ${b.annualBillion}`);
    }
  }
};
checkBids(career);

// 예전 계산으로 남아 있던 부풀려진 자동 입찰은 다음 라운드에 새 시세로 바뀐다 (사용자 수동 입찰은 유지)
const old = career.faCompetition!.negotiations[bats[0].id];
old.bids = old.bids.map((b) => ({ ...b, years: 1, totalBillion: 41, annualBillion: 41, isAutoBid: true }));

let sim = career;
for (let r = 0; r < 6; r += 1) {
  sim = advanceFaCompetitionRound(sim).nextCareer;
  checkBids(sim);
}
let signed = 0;
for (const [p0, age] of setups) {
  const p = sim.players[p0.id];
  // 우리 구단 1순위 건은 단장 승인 대기까지가 정상 (금액은 checkBids에서 확인)
  if (sim.faCompetition!.negotiations[p0.id]?.status === '단장승인대기') signed += 1;
  if (p.rosterTier === 'FA' || p.rosterTier === '해외이적' || p.contract.status !== '확정') continue;
  signed += 1;
  const aav = (p.contract.totalValue ?? 0) / (p.contract.years ?? 1);
  if (isReliever(p)) assert.ok(aav < (age >= 30 ? 18 : 28), `${age}세 불펜 계약 연 ${aav}`);
  if (age >= 38) assert.ok(aav <= 26, `${age}세 계약 연 ${aav}`);
}
assert.ok(signed >= 3, `계약이 정상적으로 성사되어야 함 (${signed}명)`);
console.log(`veteranRelieverFaPrice20261231 passed (계약 ${signed}명)`);
