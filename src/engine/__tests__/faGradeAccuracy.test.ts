import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { computeFaQualification } from '../deepFranchise';
import {
  getFaRequalificationRemainingSeasons,
  resolveKboFaGradeForPlayer,
} from '../faCompensationEngine';
import { evaluateFaGradeAndComp } from '../faCompetitionEngine';
import {
  advanceToNextSeason,
  getExternalFaMarket,
  releaseExpiredFaPlayersToMarket,
} from '../transactions';

function test2027OfficialFaGradesPreservedAndConsistent() {
  const career = createNewCareer({ teamId: 'LG', gmName: 'FA검증', seed: 701 });

  // 2027 KBO 공식 B등급 베테랑(만 35세 이상 포함)이 중복 하향되어 C등급으로 떨어지지 않아야 함
  const parkDongWan = Object.values(career.players).find(
    (p) => p.faApproved2027Grade === 'B' && p.age >= 35 && !p.releasedAfter2026
  );
  assert.ok(parkDongWan, '2027 official B-grade veteran (age >= 35) fixture must exist');

  const q = computeFaQualification(career, parkDongWan!);
  const ev = evaluateFaGradeAndComp(career, parkDongWan!);
  assert.equal(q.isFaEligible, true);
  assert.equal(q.grade, 'B', `${parkDongWan!.name} official 2027 B-grade must NOT be downgraded to C`);
  assert.equal(ev.grade, 'B', 'evaluateFaGradeAndComp must match official 2027 B-grade');

  // 2027 전체 KBO 공식 FA 시장에서 A/B/C 등급이 computeFaQualification / evaluateFaGradeAndComp / listing 모두 100% 일치
  const listings = getExternalFaMarket(career);
  const officialListings = listings.filter((l) => !l.player.releasedAfter2026 && l.player.faApproved2027Grade);
  assert.ok(officialListings.length >= 7, 'Must have official 2027 FA listings');
  for (const l of officialListings) {
    assert.equal(
      l.grade,
      l.player.faApproved2027Grade,
      `${l.player.name} 2027 listing grade must equal official faApproved2027Grade`
    );
    assert.equal(evaluateFaGradeAndComp(career, l.player).grade, l.grade);
  }

  // 방출 자유계약(releasedAfter2026)은 항상 C등급 + 무보상
  const releasedListings = listings.filter((l) => l.player.releasedAfter2026);
  assert.ok(releasedListings.length > 0, 'Must have released free agents in 2027');
  for (const r of releasedListings) {
    assert.equal(r.grade, 'C');
    assert.equal(r.cashCompBillion, 0);
    assert.equal(r.protectionLimit, null);
  }
}

function test2028FirstTimeStarsReceiveAccurateAorBGrade() {
  let career = createNewCareer({ teamId: '한화', gmName: 'FA검증', seed: 702 });
  career.gamesPlayed = career.totalRegularGames;
  career = advanceToNextSeason(career, { enterOffseasonFirst: false }).nextCareer;
  career.gamesPlayed = career.totalRegularGames;
  releaseExpiredFaPlayersToMarket(career);

  const kboFas = Object.values(career.players).filter(
    (p) => p.rosterTier === 'FA' && p.category === '국내' && !p.releasedAfter2026
  );
  const aList = kboFas.filter((p) => computeFaQualification(career, p).grade === 'A');
  const bList = kboFas.filter((p) => computeFaQualification(career, p).grade === 'B');
  const cList = kboFas.filter((p) => computeFaQualification(career, p).grade === 'C');

  assert.ok(aList.length >= 3, `2028 FA class must have realistic A-grade stars (got ${aList.length})`);
  assert.ok(bList.length >= 12, `2028 FA class must have realistic B-grade regulars (got ${bList.length})`);
  assert.ok(cList.length >= 10, `2028 FA class must still have C-grade vets/depth (got ${cList.length})`);

  // 예비 첫 FA 핵심 선수(만 34세 이하 OVR 80+ / 연봉 2.5억+)는 A등급이어야 함 (과거 버그: 고액 다년계약에 밀려 C등급)
  const primeEliteFirstFa = kboFas.find(
    (p) =>
      p.age <= 34 &&
      p.ability >= 81 &&
      (p.contract.annualSalary >= 4.0 || (p.previousAnnualSalary ?? 0) >= 4.0) &&
      (p.faQualificationCount ?? 0) === 0
  );
  assert.ok(primeEliteFirstFa, 'Must have a prime OVR 81+ first-time FA in 2028');
  assert.equal(
    computeFaQualification(career, primeEliteFirstFa!).grade,
    'A',
    `Prime elite first-time FA ${primeEliteFirstFa!.name} (OVR ${primeEliteFirstFa!.ability}) must be A-grade`
  );
  assert.equal(
    evaluateFaGradeAndComp(career, primeEliteFirstFa!).grade,
    'A',
    'evaluateFaGradeAndComp must agree on A-grade'
  );
}

function testFourYearRequalificationCooldownAndMultiSeasonBalance() {
  const career = createNewCareer({ teamId: 'LG', gmName: '재자격검증', seed: 703 });
  const target = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군' && p.ability >= 80 && p.age <= 30
  )!;
  assert.ok(target);
  target.serviceYears = 9;
  target.registrationDays = 9 * 145;
  target.contract.annualSalary = 10;
  target.contract.yearsRemaining = 1;
  target.signedAsFaSeason = 2027;
  target.faQualificationCount = 1;

  // 2028, 2029, 2030 시즌에는 4년 미경과로 FA 재자격 미충족
  for (const yr of [2028, 2029, 2030]) {
    career.season = yr;
    career.phase = 'REGULAR_SEASON';
    assert.equal(getFaRequalificationRemainingSeasons(target, yr), 4 - (yr - 2027));
    const q = computeFaQualification(career, target);
    assert.equal(q.isFaEligible, false, `Season ${yr}: must NOT re-qualify before 4 seasons since 2027 FA`);
    assert.equal(q.grade, null);
  }

  // 2031 시즌(4년 경과)에는 FA 재자격 취득 + 2회차 FA 상한(최대 B등급) 적용
  career.season = 2031;
  career.phase = 'REGULAR_SEASON';
  assert.equal(getFaRequalificationRemainingSeasons(target, 2031), 0);
  const q2031 = computeFaQualification(career, target);
  assert.equal(q2031.isFaEligible, true, 'Season 2031 (4 seasons after 2027 FA) must re-qualify for FA');
  assert.equal(q2031.grade, 'B', '2nd-time FA star must be capped at B-grade (not A, not dumped to C)');
  assert.equal(resolveKboFaGradeForPlayer(career, target, 2031).grade, 'B');

  // 다년 시뮬레이션(2027~2031)에서 매년 FA 시장이 110+명 폭증하지 않고 A/B/C 균형 + 일관성 유지
  let sim = createNewCareer({ teamId: 'LG', gmName: '다년FA검증', seed: 704 });
  for (let yr = 0; yr < 5; yr++) {
    if (yr > 0) {
      sim.gamesPlayed = sim.totalRegularGames;
      releaseExpiredFaPlayersToMarket(sim);
    }
    const fas = Object.values(sim.players).filter(
      (p) => p.rosterTier === 'FA' && p.category === '국내' && !p.releasedAfter2026
    );
    const abCount = fas.filter((p) => {
      const g = computeFaQualification(sim, p).grade;
      assert.equal(evaluateFaGradeAndComp(sim, p).grade, g, `${p.name} grade mismatch in ${sim.season}`);
      return g === 'A' || g === 'B';
    }).length;
    if (sim.season >= 2029) {
      assert.ok(
        fas.length <= 65,
        `Season ${sim.season} FA count should stay realistic with 4-year cooldown (got ${fas.length})`
      );
      assert.ok(
        abCount >= 6,
        `Season ${sim.season} must have healthy A/B-grade FA count (got ${abCount} of ${fas.length})`
      );
    }
    sim = advanceToNextSeason(sim, { enterOffseasonFirst: false }).nextCareer;
  }
}

test2027OfficialFaGradesPreservedAndConsistent();
test2028FirstTimeStarsReceiveAccurateAorBGrade();
testFourYearRequalificationCooldownAndMultiSeasonBalance();
console.log('ALL FA GRADE ACCURACY TESTS PASSED');
