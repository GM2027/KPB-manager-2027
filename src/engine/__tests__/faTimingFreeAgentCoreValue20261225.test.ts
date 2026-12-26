import assert from 'node:assert/strict';
import { getPlayerFaCountdownInfo } from '../../components/PlayerStatusCompact';
import { getRequiredFaSeasons, isFourYearCollegeEntrant } from '../../data/faServiceTime';
import { createNewCareer } from '../../data/newGameTemplate';
import { sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import type { Player } from '../../types/kbo';
import { computeFaQualification } from '../deepFranchise';
import { quoteNonFaMultiYearContract } from '../franchiseStarEngine';
import {
  buildYearlySalarySchedule,
  computePlayerContractPreference,
  computeRequiredNonFaContractTargets,
  evaluateLongTermNegotiationStep,
} from '../longTermContractEngine';
import { getExternalFaMarket } from '../transactions';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✅ [PASS] ${name}`);
  } catch (err) {
    console.error(`❌ [FAIL] ${name}`);
    throw err;
  }
}

const career = createNewCareer({ teamId: '한화', gmName: 'FA현실화', seed: 3, skipPreGameEditor: true });
const byName = (c: typeof career, name: string): Player => {
  const p = Object.values(c.players).find((x) => x.name === name);
  assert.ok(p, `${name} 선수가 있어야 함`);
  return p;
};

runTest('확인된 주요 선수의 FA 취득 예정 시즌', () => {
  const expected: Record<string, number> = {
    박성하: 2027,
    김지철: 2027,
    곽범: 2028,
    김영균: 2028,
    신민현: 2028,
    안우준: 2028,
    문보강: 2028,
    소형진: 2029,
    김도용: 2030,
    고우식: 2030,
    문현범: 2030,
    손주용: 2031,
  };
  for (const [name, season] of Object.entries(expected)) {
    const info = getPlayerFaCountdownInfo(career, byName(career, name));
    assert.equal(career.season - 1 + (info?.seasonsUntilFa ?? -99), season, `${name} FA 시기`);
  }
});

runTest('국내 4년제 대졸만 7시즌, 전문대·해외 대학·고졸은 8시즌', () => {
  assert.equal(isFourYearCollegeEntrant({ school: '휘문고-연세대', birthYear: 1994, draftYear: 2017 }), true);
  assert.equal(isFourYearCollegeEntrant({ school: '경북고-강릉영동대', birthYear: 1997, draftYear: 2018 }), false);
  assert.equal(isFourYearCollegeEntrant({ school: '상원고-후쿠오카경제대', birthYear: 1994, draftYear: 2017 }), false);
  assert.equal(isFourYearCollegeEntrant({ school: '서울고', birthYear: 1999, draftYear: 2018 }), false);
  assert.equal(getRequiredFaSeasons(byName(career, '최지현')), 7);
  assert.equal(getRequiredFaSeasons(byName(career, '곽범')), 8);
});

runTest('2025·2026 FA 계약 선수는 4시즌 재자격 기간 적용', () => {
  for (const [name, season] of [['하주식', 2028], ['조상욱', 2029], ['최형욱', 2029]] as const) {
    const p = byName(career, name);
    assert.equal(computeFaQualification(career, p).isFaEligible, false, `${name} 재자격 전`);
    assert.equal(career.season - 1 + getPlayerFaCountdownInfo(career, p)!.seasonsUntilFa, season, name);
  }
});

runTest('모든 국내 선수의 연차는 입단 이후 경과 시즌을 넘지 않음', () => {
  for (const p of Object.values(career.players)) {
    if (p.category !== '국내') continue;
    assert.ok((p.registrationDays ?? 0) >= p.serviceYears * 145, `${p.name} 등록일수`);
    if (typeof p.draftYear === 'number' && !p.faApproved2027Grade) {
      assert.ok(p.serviceYears <= Math.max(0, 2027 - p.draftYear), `${p.name} 연차 ${p.serviceYears}`);
    }
  }
});

runTest('v62 마이그레이션: 개막 전 세이브는 새 기준, 진행 세이브는 쌓은 연차 보존, 에디터 수정 보존', () => {
  const fresh = structuredClone(career);
  const kwak = byName(fresh, '곽범');
  kwak.serviceYears = 5;
  kwak.registrationDays = 725;
  const edited = byName(fresh, '박성하');
  edited.serviceYears = 3;
  edited.registrationDays = 435;
  fresh.editorOriginals = { players: { [edited.id]: structuredClone(edited) } };
  fresh.databaseVersion = 'v61_2027_dec24_real_contracts';
  sanitizeCareerOvrPotInPlace(fresh);
  assert.equal(fresh.databaseVersion, 'v62_2027_fa_service_time');
  assert.equal(kwak.serviceYears, 6);
  assert.equal(edited.serviceYears, 3);

  const later = structuredClone(career);
  later.season = 2029;
  later.databaseVersion = 'v61_2027_dec24_real_contracts';
  const joo = byName(later, '김주완'); // 구 기준 5 → 신 기준 6
  joo.serviceYears = 7;
  joo.registrationDays = 7 * 145;
  sanitizeCareerOvrPotInPlace(later);
  assert.equal(joo.serviceYears, 8);
  const days = joo.registrationDays;
  sanitizeCareerOvrPotInPlace(later);
  assert.equal(joo.registrationDays, days, '재로드해도 중복 가산되지 않음');
});

runTest('공식 FA 7명과 방출 무소속 선수를 구분할 수 있음', () => {
  const market = getExternalFaMarket(career);
  const official = market.filter((x) => !x.player.releasedAfter2026);
  const released = market.filter((x) => x.player.releasedAfter2026);
  const allOfficial = Object.values(career.players).filter(
    (p) => p.category === '국내' && p.rosterTier === 'FA' && !p.releasedAfter2026
  );
  assert.equal(allOfficial.length, 7);
  assert.equal(official.length, 7 - allOfficial.filter((p) => (p.formerTeamId ?? p.teamId) === '한화').length);
  assert.ok(released.length > 0);
  assert.equal(getPlayerFaCountdownInfo(career, released[0].player), null, '무소속 선수에 FA 배지 미표시');
});

runTest('문현범·허인수·문동준 8년 계약은 150억 미만으로 불가능, 적정가는 수락', () => {
  for (const name of ['문현범', '허인수', '문동준']) {
    const p = byName(career, name);
    const pref = computePlayerContractPreference(career, p);
    const targets = computeRequiredNonFaContractTargets(pref, 8);
    assert.ok(targets.minGuaranteedBaseTotal >= 150, `${name} 최소 ${targets.minGuaranteedBaseTotal}억`);
    const negotiate = (total: number) =>
      evaluateLongTermNegotiationStep(
        career,
        p,
        {
          years: 8,
          signingBonusBillion: 0,
          salaryStructure: '균등',
          annualSalariesByYear: buildYearlySalarySchedule(8, total, '균등'),
          incentiveTotalBillion: 0,
          optionType: '없음',
          optionYearSalaryBillion: 0,
          optionBuyoutBillion: 0,
        },
        2
      );
    const offer = (total: number) => negotiate(total).accepted;
    assert.equal(offer(50), false, `${name} 50억 거절`);
    assert.equal(offer(145), false, `${name} 145억 거절`);
    const counter = negotiate(50).counterSuggestion!.totalGuaranteedBillion;
    assert.equal(offer(counter), true, `${name} 역제안 ${counter}억을 그대로 받으면 합의`);
    const quote = quoteNonFaMultiYearContract(career, p, 6);
    assert.ok(
      quote.minAcceptedTotalBillion >=
        computeRequiredNonFaContractTargets(pref, 6).minGuaranteedBaseTotal - 1,
      `${name} 특별 재계약 경로도 같은 하한`
    );
    assert.ok(quote.suggestedTotalBillion >= quote.minAcceptedTotalBillion);
  }
});

runTest('핵심 유망주 비FA 다년계약은 8년 200억 이상, 기본 제시액은 그대로 합의됨', () => {
  for (const name of ['문현범', '허인수', '문동준']) {
    const p = byName(career, name);
    const quote = quoteNonFaMultiYearContract(career, p);
    assert.equal(quote.yearRange.maxYears, 8, name);
    assert.ok(quote.minAcceptedTotalBillion >= 200, `${name} 8년 ${quote.minAcceptedTotalBillion}억`);
    assert.ok(quote.minAcceptedTotalBillion <= 330, `${name} 8년 ${quote.minAcceptedTotalBillion}억`);
    assert.ok(quote.suggestedTotalBillion >= quote.minAcceptedTotalBillion);
    assert.ok(quote.suggestedTotalBillion <= quote.minAcceptedTotalBillion * 1.03, `${name} 과다 제시 없음`);
    const four = quoteNonFaMultiYearContract(career, p, 4).minAcceptedTotalBillion;
    assert.ok(four >= 90, `${name} 4년 ${four}억`);
  }
  // 특급 잠재력 유망주는 상세 협상으로도 간편 제안보다 크게 싸지지 않음
  const closer = byName(career, '김서훈');
  const closerDetail = computeRequiredNonFaContractTargets(computePlayerContractPreference(career, closer), 6);
  assert.ok(closerDetail.targetBaseTotal >= quoteNonFaMultiYearContract(career, closer, 6).minAcceptedTotalBillion * 0.9);
  // 평범한 선수는 기존 기간·금액 유지
  const normal = quoteNonFaMultiYearContract(career, byName(career, '최인후'), 4);
  assert.equal(normal.yearRange.maxYears, 6);
  assert.ok(normal.minAcceptedTotalBillion < 30);
});

runTest('평범한 젊은 선수의 장기계약 금액은 과도하게 오르지 않음', () => {
  const pref = computePlayerContractPreference(career, byName(career, '최인후'));
  assert.ok(computeRequiredNonFaContractTargets(pref, 8).targetBaseTotal < 40);
});
