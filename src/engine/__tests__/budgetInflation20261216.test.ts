/**
 * 구단 운영 예산 물가 상승(인플레이션) 반영 — 시즌이 지날수록 운영 예산 기준·하한·상한이 연 3%씩 증가
 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { TEAM_IDS } from '../../data/kboTeams';
import { ensureClubFinancesInPlace } from '../clubFinancesEngine';
import {
  computeNextSeasonBudget,
  getSeasonBudgetInflationFactor,
  getSeasonBudgetBase,
  SEASON_BUDGET_MAX_BILLION,
  settleAndAllocateSeasonBudgetsInPlace,
} from '../seasonBudgetEngine';

let passed = 0;
const t = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

t('물가 배율: 2027 = 1, 이후 연 3% 복리, 시즌 정보 없음 = 1', () => {
  assert.equal(getSeasonBudgetInflationFactor(2027), 1);
  assert.equal(getSeasonBudgetInflationFactor(2026), 1);
  assert.equal(getSeasonBudgetInflationFactor(undefined), 1);
  assert.ok(Math.abs(getSeasonBudgetInflationFactor(2028) - 1.03) < 1e-9);
  assert.ok(Math.abs(getSeasonBudgetInflationFactor(2030) - 1.03 ** 3) < 1e-9);
  // 비정상 시즌 값에도 폭주하지 않음 (최대 40년)
  assert.ok(getSeasonBudgetInflationFactor(9999) <= 1.03 ** 40 + 1e-9);
});

t('같은 조건이면 나중 시즌 예산이 더 크고, 상한도 함께 오른다', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: '물가테스터', seed: 2027 });
  const base = {
    career,
    teamId: 'LG' as const,
    rank: 1,
    teamCount: 10,
    isChampion: true,
    revenueBillion: 200,
    leagueAvgRevenueBillion: 150,
    financialScore: 90,
    committedPayrollBillion: 0,
  };
  const y2028 = computeNextSeasonBudget({ ...base, prevBudgetBillion: 200, season: 2028 });
  const y2035 = computeNextSeasonBudget({ ...base, prevBudgetBillion: 240, season: 2035 });
  const noSeason = computeNextSeasonBudget({ ...base, prevBudgetBillion: 200 });
  assert.ok(y2035.budgetBillion > y2028.budgetBillion, `${y2035.budgetBillion} > ${y2028.budgetBillion}`);
  // 기존 상한 200억은 시즌 정보가 없을 때 그대로 유지 (기존 동작 보존)
  assert.ok(noSeason.rawBudgetBillion <= SEASON_BUDGET_MAX_BILLION);
  // 2035 상한 = 200 × 1.03^8 ≈ 253.4 → 기존 200억을 넘을 수 있음
  assert.ok(y2035.rawBudgetBillion > SEASON_BUDGET_MAX_BILLION, `2035 예산 ${y2035.rawBudgetBillion}`);
  assert.ok(y2035.rawBudgetBillion <= SEASON_BUDGET_MAX_BILLION * getSeasonBudgetInflationFactor(2035) + 0.1);
  assert.ok(y2035.factors.some((f) => f.label.startsWith('물가 상승 반영')), '예산 산정 내역에 물가 상승 표시');
  assert.ok(!noSeason.factors.some((f) => f.label.startsWith('물가 상승 반영')));
});

t('시즌 전환을 10번 반복하면 모든 구단 기본 배정 예산이 꾸준히 증가 (전년 대비 ±8% 제한 유지)', () => {
  const career = createNewCareer({ teamId: 'LG', gmName: '물가테스터', seed: 5151 });
  ensureClubFinancesInPlace(career);
  const ranking = [...TEAM_IDS].filter((x) => x !== '신생');
  const first = new Map<string, number>();
  const last = new Map<string, number>();
  let season = career.season;
  for (let i = 0; i < 10; i++) {
    // 매 시즌 중위권·보통 재정으로 순위를 돌려 가며 결산 (성적 요인이 한쪽으로 쏠리지 않게)
    const rot = [...ranking.slice(i % ranking.length), ...ranking.slice(0, i % ranking.length)];
    settleAndAllocateSeasonBudgetsInPlace(career, season, season + 1, rot, rot[0]);
    for (const r of career.seasonBudgetLedger ?? []) {
      if (r.season !== season + 1) continue;
      const raw = r.budgetBillion - r.parentTopUpBillion;
      assert.ok(raw <= r.prevBudgetBillion * 1.08 + 0.2, `${r.teamId} ${r.season} 변동 폭 제한`);
      if (i === 0) first.set(r.teamId, raw);
      last.set(r.teamId, raw);
    }
    season++;
  }
  for (const tid of ranking) {
    const a = first.get(tid)!;
    const b = last.get(tid)!;
    assert.ok(b > a, `${tid}: ${a} → ${b} 증가`);
  }
  // 대략 9년치 물가(1.03^9 ≈ 1.30) 만큼 기본 예산 수준이 올라감 (리그 평균 기준)
  const avg = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0) / m.size;
  const growth = avg(last) / avg(first);
  assert.ok(growth > 1.15 && growth < 1.45, `리그 평균 예산 증가율 ${growth.toFixed(3)}`);
  console.log(
    `    리그 평균 기본 예산 ${avg(first).toFixed(1)}억 → ${avg(last).toFixed(1)}억 (×${growth.toFixed(3)}) · LG 기준 ${getSeasonBudgetBase('LG')}억`
  );
});

console.log(`budgetInflation: ${passed} passed`);
